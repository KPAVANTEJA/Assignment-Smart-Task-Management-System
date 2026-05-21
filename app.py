"""
Smart Task Management System

"""

from flask import Flask, request, jsonify, session, render_template, redirect, url_for
from flask_socketio import SocketIO, emit
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime
from functools import wraps
from dotenv import load_dotenv
import os

load_dotenv()  # loads .env file automatically

from database import db, User, Task
from analytics import get_analytics

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev-secret-key-change-in-production')
app.config['SQLALCHEMY_DATABASE_URI'] = os.environ.get(
    'DATABASE_URL',
    'postgresql://postgres:password@localhost:5432/task_manager'
)
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db.init_app(app)
socketio = SocketIO(app, cors_allowed_origins="*")


# ─────────────────────────────────────────────
# Auth helpers
# ─────────────────────────────────────────────

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            if request.is_json:
                return jsonify({'error': 'Authentication required'}), 401
            return redirect(url_for('login_page'))
        return f(*args, **kwargs)
    return decorated


def get_current_user():
    return User.query.get(session['user_id']) if 'user_id' in session else None


# ─────────────────────────────────────────────
# Page routes
# ─────────────────────────────────────────────

@app.route('/')
def index():
    if 'user_id' in session:
        return redirect(url_for('dashboard'))
    return redirect(url_for('login_page'))


@app.route('/login')
def login_page():
    if 'user_id' in session:
        return redirect(url_for('dashboard'))
    return render_template('login.html')


@app.route('/register')
def register_page():
    if 'user_id' in session:
        return redirect(url_for('dashboard'))
    return render_template('register.html')


@app.route('/dashboard')
@login_required
def dashboard():
    user = get_current_user()
    return render_template('dashboard.html', user=user)


# ─────────────────────────────────────────────
# Auth API
# ─────────────────────────────────────────────

@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.get_json()
    name = data.get('name', '').strip()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not name or not email or not password:
        return jsonify({'error': 'All fields are required'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({'error': 'Email already registered'}), 409

    user = User(name=name, email=email,
                password_hash=generate_password_hash(password))
    db.session.add(user)
    db.session.commit()

    session['user_id'] = user.id
    return jsonify({'message': 'Registration successful', 'user': user.to_dict()}), 201


@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify({'error': 'Invalid email or password'}), 401

    session['user_id'] = user.id
    return jsonify({'message': 'Login successful', 'user': user.to_dict()}), 200


@app.route('/api/auth/logout', methods=['POST'])
@login_required
def logout():
    session.clear()
    return jsonify({'message': 'Logged out successfully'}), 200


@app.route('/api/auth/me', methods=['GET'])
@login_required
def me():
    return jsonify(get_current_user().to_dict()), 200


# ─────────────────────────────────────────────
# Task API
# ─────────────────────────────────────────────

@app.route('/api/tasks', methods=['GET'])
@login_required
def get_tasks():
    user_id = session['user_id']
    status   = request.args.get('status')
    priority = request.args.get('priority')

    query = Task.query.filter_by(user_id=user_id)
    if status:
        query = query.filter_by(status=status)
    if priority:
        query = query.filter_by(priority=priority)

    tasks = query.order_by(Task.created_at.desc()).all()
    return jsonify({'tasks': [t.to_dict() for t in tasks], 'count': len(tasks)}), 200


@app.route('/api/tasks', methods=['POST'])
@login_required
def add_task():
    data = request.get_json()
    title    = data.get('title', '').strip()
    priority = data.get('priority', 'medium')
    status   = data.get('status', 'pending')

    if not title:
        return jsonify({'error': 'Title is required'}), 400
    if priority not in ('low', 'medium', 'high'):
        return jsonify({'error': 'Priority must be low, medium, or high'}), 400
    if status not in ('pending', 'in_progress', 'completed'):
        return jsonify({'error': 'Invalid status'}), 400

    task = Task(
        title=title,
        description=data.get('description', '').strip(),
        priority=priority,
        status=status,
        user_id=session['user_id']
    )
    db.session.add(task)
    db.session.commit()

    task_data = task.to_dict()
    socketio.emit('task_added', task_data)
    socketio.emit('analytics_update', get_analytics(session['user_id']))

    return jsonify({'message': 'Task created', 'task': task_data}), 201


@app.route('/api/tasks/<int:task_id>', methods=['GET'])
@login_required
def get_task(task_id):
    task = Task.query.filter_by(id=task_id, user_id=session['user_id']).first()
    if not task:
        return jsonify({'error': 'Task not found'}), 404
    return jsonify(task.to_dict()), 200


@app.route('/api/tasks/<int:task_id>', methods=['PUT'])
@login_required
def update_task(task_id):
    task = Task.query.filter_by(id=task_id, user_id=session['user_id']).first()
    if not task:
        return jsonify({'error': 'Task not found'}), 404

    data = request.get_json()
    if 'title' in data:
        title = data['title'].strip()
        if not title:
            return jsonify({'error': 'Title cannot be empty'}), 400
        task.title = title
    if 'description' in data:
        task.description = data['description'].strip()
    if 'priority' in data:
        if data['priority'] not in ('low', 'medium', 'high'):
            return jsonify({'error': 'Invalid priority'}), 400
        task.priority = data['priority']
    if 'status' in data:
        if data['status'] not in ('pending', 'in_progress', 'completed'):
            return jsonify({'error': 'Invalid status'}), 400
        task.status = data['status']

    task.updated_at = datetime.utcnow()
    from sqlalchemy.orm.attributes import flag_modified
    flag_modified(task, 'title')
    flag_modified(task, 'status')
    flag_modified(task, 'priority')
    flag_modified(task, 'description')
    db.session.commit()
    db.session.refresh(task)

    task_data = task.to_dict()
    socketio.emit('task_updated', task_data)
    socketio.emit('analytics_update', get_analytics(session['user_id']))

    return jsonify({'message': 'Task updated', 'task': task_data}), 200


@app.route('/api/tasks/<int:task_id>', methods=['DELETE'])
@login_required
def delete_task(task_id):
    task = Task.query.filter_by(id=task_id, user_id=session['user_id']).first()
    if not task:
        return jsonify({'error': 'Task not found'}), 404

    db.session.delete(task)
    db.session.commit()

    socketio.emit('task_deleted', {'id': task_id})
    socketio.emit('analytics_update', get_analytics(session['user_id']))

    return jsonify({'message': 'Task deleted'}), 200


# ─────────────────────────────────────────────
# Analytics API
# ─────────────────────────────────────────────

@app.route('/api/analytics', methods=['GET'])
@login_required
def analytics():
    return jsonify(get_analytics(session['user_id'])), 200


# ─────────────────────────────────────────────
# WebSocket events
# ─────────────────────────────────────────────

@socketio.on('connect')
def on_connect():
    emit('connected', {'message': 'WebSocket connected'})


@socketio.on('ping')
def on_ping():
    emit('pong', {'time': datetime.utcnow().isoformat()})


# ─────────────────────────────────────────────
# App entry point
# ─────────────────────────────────────────────

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
    socketio.run(app, debug=True, host='127.0.0.1', port=5000)
