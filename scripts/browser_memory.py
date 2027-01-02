"""Optional Linux memory measurements for the browser under test."""
import os


def processes():
    # Only descendants of this study. A process can exit during navigation.
    try:
        import psutil
    except ImportError:
        return None
    values = []
    for proc in psutil.Process().children(recursive=True):
        try:
            name = proc.name()
            if proc.ppid() == os.getpid() or proc.status() == psutil.STATUS_ZOMBIE:
                continue
            info = proc.memory_full_info()
            values.append(dict(pid=proc.pid, name=name, rss=info.rss, uss=getattr(info, 'uss', None)))
        except psutil.Error:
            continue
    return values
