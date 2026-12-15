
import cv2
import numpy as np


KEY_LANDMARKS = {
    1: "Nose",
    152: "Chin",
    33: "R-Eye Outer",
    133: "R-Eye Inner",
    263: "L-Eye Outer",
    362: "L-Eye Inner",
    468: "R-Iris",
    473: "L-Iris",
    61: "R-Mouth",
    291: "L-Mouth"
}


def draw_detection(
    frame,
    detection,
    show_all_landmarks=True,
    show_key_landmarks=True
):
    display = frame.copy()

    if not detection["face_detected"]:
        return display

    points = detection["landmarks_pixel"]

    height, width = display.shape[:2]

    # Draw all facial landmarks
    if show_all_landmarks:
        for x, y in points:

            px = int(round(x))
            py = int(round(y))

            if 0 <= px < width and 0 <= py < height:
                cv2.circle(
                    display,
                    (px, py),
                    1,
                    (0, 220, 0),
                    -1
                )

    # Draw important landmarks
    if show_key_landmarks:
        for index, name in KEY_LANDMARKS.items():

            if index >= len(points):
                continue

            x, y = points[index]

            px = int(round(x))
            py = int(round(y))

            if not (
                0 <= px < width
                and 0 <= py < height
            ):
                continue

            color = (
                (255, 0, 255)
                if index in [468, 473]
                else (0, 255, 255)
            )

            cv2.circle(
                display,
                (px, py),
                4,
                color,
                -1
            )

            cv2.putText(
                display,
                str(index),
                (px + 5, py - 5),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.35,
                color,
                1,
                cv2.LINE_AA
            )

    # Draw face bounding box
    x1, y1, x2, y2 = detection["bounding_box"]

    cv2.rectangle(
        display,
        (x1, y1),
        (min(x2, width - 1), min(y2, height - 1)),
        (255, 180, 0),
        2
    )

    return display


def extract_face_roi(frame, detection):
    if not detection["face_detected"]:
        return None

    x1, y1, x2, y2 = detection["bounding_box"]

    if x2 <= x1 or y2 <= y1:
        return None

    return frame[y1:y2, x1:x2].copy()
