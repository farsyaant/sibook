
import math


class FrameSampler:
    def __init__(self, target_fps=10):
        if not math.isfinite(target_fps) or target_fps <= 0:
            raise ValueError("Target FPS must be positive")

        self.target_fps = target_fps
        self.interval = 1.0 / target_fps
        self.next_sample_time = None
        self.sampled_frames = 0

    def should_process(self, timestamp):
        if self.next_sample_time is None:
            self.next_sample_time = timestamp

        if timestamp + 1e-9 >= self.next_sample_time:
            # Advance sampling schedule
            missed = max(
                0,
                math.floor(
                    (timestamp - self.next_sample_time)
                    / self.interval + 1e-9
                )
            )

            self.next_sample_time += (
                missed + 1
            ) * self.interval

            self.sampled_frames += 1
            return True

        return False

    def reset(self):
        self.next_sample_time = None
        self.sampled_frames = 0
