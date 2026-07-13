"""Tiny stand-in for skyCommand's Prophet/LightGBM forecast scripts.

Node spawns this as a subprocess, reads stdout, and parses it as JSON.
That is exactly the pattern skyCommand uses in ForecastOrchestrator —
the maths lives in Python, the web app lives in Node.
"""

import json

import numpy as np


def forecast_occupancy(history, periods=3):
    """Fit a straight line through history and extend it forward."""
    x = np.arange(len(history))
    y = np.array(history, dtype=float)
    slope, intercept = np.polyfit(x, y, 1)
    future_x = np.arange(len(history), len(history) + periods)
    return [round(float(slope * i + intercept), 1) for i in future_x]


if __name__ == "__main__":
    history = [72, 74, 75, 77, 78, 78]
    print(
        json.dumps(
            {
                "model": "linear-trend",
                "history": history,
                "forecast": forecast_occupancy(history),
            }
        )
    )
