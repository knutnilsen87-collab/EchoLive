"""Lager maest-30s-int8.onnx.part0-3 i assets/genre av den publiserte MAEST-modellen.

  pip install onnx onnxruntime
  Last ned discogs-maest-30s-pw-2.onnx fra https://essentia.upf.edu/models/feature-extractors/maest/
  python scripts/quantize-genre-model.py discogs-maest-30s-pw-2.onnx assets/genre
"""
import os
import sys
import tempfile

import onnx
from onnxruntime.quantization import QuantType, quantize_dynamic

source, target = sys.argv[1:3]
model = onnx.load(source)
logits = [o for o in model.graph.output if o.name == "logits"]
del model.graph.output[:]
model.graph.output.extend(logits)
with tempfile.TemporaryDirectory() as tmp:
    slim, small = os.path.join(tmp, "slim.onnx"), os.path.join(tmp, "int8.onnx")
    onnx.save(model, slim)
    quantize_dynamic(slim, small, weight_type=QuantType.QInt8, op_types_to_quantize=["MatMul", "Gemm"], per_channel=True)
    data = open(small, "rb").read()
for i in range(4):
    with open(os.path.join(target, f"maest-30s-int8.onnx.part{i}"), "wb") as f:
        f.write(data[i * 24_000_000 : (i + 1) * 24_000_000 if i < 3 else None])
