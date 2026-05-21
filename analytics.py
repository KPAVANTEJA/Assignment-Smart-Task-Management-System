"""
Analytics Module — Pandas & NumPy powered task statistics
"""

import pandas as pd
import numpy as np
from database import Task


def get_analytics(user_id: int) -> dict:
    """Return comprehensive task analytics for a given user."""

    tasks = Task.query.filter_by(user_id=user_id).all()

    if not tasks:
        return _empty_analytics()

    # Build DataFrame
    records = [
        {
            'id':         t.id,
            'title':      t.title,
            'priority':   t.priority,
            'status':     t.status,
            'created_at': pd.Timestamp(t.created_at),
            'updated_at': pd.Timestamp(t.updated_at),
        }
        for t in tasks
    ]
    df = pd.DataFrame(records)

    total        = len(df)
    completed    = int((df['status'] == 'completed').sum())
    in_progress  = int((df['status'] == 'in_progress').sum())
    pending      = int((df['status'] == 'pending').sum())

    # NumPy: completion percentage rounded to 2 decimal places
    completion_pct = float(np.round((completed / total) * 100, 2)) if total else 0.0

    # Priority breakdown
    priority_counts = df['priority'].value_counts().to_dict()

    # Status breakdown
    status_counts = df['status'].value_counts().to_dict()

    # Daily task creation trend (last 7 days)
    df['date'] = df['created_at'].dt.date
    daily = (
        df.groupby('date').size()
        .reset_index(name='count')
        .tail(7)
    )
    daily_trend = [
        {'date': str(row['date']), 'count': int(row['count'])}
        for _, row in daily.iterrows()
    ]

    # Average completion time (updated_at - created_at for completed tasks)
    completed_df = df[df['status'] == 'completed'].copy()
    if not completed_df.empty:
        completed_df['duration_hours'] = (
            (completed_df['updated_at'] - completed_df['created_at'])
            .dt.total_seconds() / 3600
        )
        avg_completion_hours = float(np.round(completed_df['duration_hours'].mean(), 2))
    else:
        avg_completion_hours = 0.0

    # Priority-wise completion rate using NumPy
    priority_completion = {}
    for prio in ['high', 'medium', 'low']:
        prio_df = df[df['priority'] == prio]
        if len(prio_df):
            rate = float(np.round(
                (prio_df['status'] == 'completed').sum() / len(prio_df) * 100, 2
            ))
        else:
            rate = 0.0
        priority_completion[prio] = rate

    return {
        'total':                 total,
        'completed':             completed,
        'in_progress':           in_progress,
        'pending':               pending,
        'completion_percentage': completion_pct,
        'priority_counts':       {
            'high':   priority_counts.get('high', 0),
            'medium': priority_counts.get('medium', 0),
            'low':    priority_counts.get('low', 0),
        },
        'status_counts':         {
            'pending':     status_counts.get('pending', 0),
            'in_progress': status_counts.get('in_progress', 0),
            'completed':   status_counts.get('completed', 0),
        },
        'daily_trend':            daily_trend,
        'avg_completion_hours':   avg_completion_hours,
        'priority_completion':    priority_completion,
    }


def _empty_analytics() -> dict:
    return {
        'total': 0, 'completed': 0, 'in_progress': 0, 'pending': 0,
        'completion_percentage': 0.0,
        'priority_counts':      {'high': 0, 'medium': 0, 'low': 0},
        'status_counts':        {'pending': 0, 'in_progress': 0, 'completed': 0},
        'daily_trend':          [],
        'avg_completion_hours': 0.0,
        'priority_completion':  {'high': 0.0, 'medium': 0.0, 'low': 0.0},
    }
