"""학습 공통 설정: 다른 작업에 간섭하지 않도록 스레드 수를 제한한다. DP_LOW=1이면 우선순위도 낮춘다."""
import os, sys
def polite(threads=4):
    os.environ.setdefault("OMP_NUM_THREADS", str(threads))
    if os.environ.get("DP_LOW") == "1":
        if sys.platform == "win32":
            import ctypes; k = ctypes.windll.kernel32; k.GetCurrentProcess.restype = ctypes.c_void_p
            k.SetPriorityClass(ctypes.c_void_p(k.GetCurrentProcess()), 0x4000)  # BELOW_NORMAL
        else: os.nice(5)
    import torch; torch.set_num_threads(threads)
