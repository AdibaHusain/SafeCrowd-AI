import cv2
import numpy as np


class YoloWrapper:
    """YOLOv9m person detector (fine-tuned on WiderPerson, imgsz 960).

    Settings are the ones recommended in ml-training/yolov9m/README.md:
    conf 0.25, NMS iou 0.7, max_det 1000. Same as ml-training/yolov9m/person_detector.py.
    """

    def __init__(self, weights_path, device, imgsz=960, conf=0.25, iou=0.7, max_det=1000):
        from ultralytics import YOLO  # imported here so the service can start without it

        self.model = YOLO(str(weights_path))
        self.imgsz, self.conf, self.iou, self.max_det = imgsz, conf, iou, max_det
        self.device = 0 if str(device).startswith("cuda") else "cpu"
        self.half = str(device).startswith("cuda")

    def predict(self, rgb: np.ndarray):
        """rgb: HxWx3 uint8. Returns (count: int, boxes: list[dict]) in pixel coords of `rgb`."""
        bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)   # ultralytics expects BGR numpy arrays
        res = self.model.predict(
            bgr, imgsz=self.imgsz, conf=self.conf, iou=self.iou, max_det=self.max_det,
            classes=[0], device=self.device, half=self.half, verbose=False)[0]
        xyxy = res.boxes.xyxy.cpu().numpy()
        score = res.boxes.conf.cpu().numpy()
        boxes = [
            {"x1": float(b[0]), "y1": float(b[1]), "x2": float(b[2]), "y2": float(b[3]), "confidence": float(c)}
            for b, c in zip(xyxy, score)
        ]
        return len(boxes), boxes
