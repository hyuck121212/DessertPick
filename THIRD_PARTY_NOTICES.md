# 외부 자료와 라이선스

| 자료 | 저장소에 든 형태 | 조건 |
| --- | --- | --- |
| [PP-OCRv5 mobile det](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx) (PaddlePaddle) | `public/models/menu-det.onnx`, 수정 없음 | Apache-2.0 |
| [korean PP-OCRv5 mobile rec](https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec) (PaddlePaddle) | `public/models/menu-rec-ko.onnx`, **헤드를 다시 학습해 수정함** | Apache-2.0 |
| [ConvNeXt-Nano in12k_ft_in1k](https://huggingface.co/timm/convnext_nano.in12k_ft_in1k) (timm) | `public/models/food-cls.onnx`, **마지막 단계와 분류기를 다시 학습해 수정함** | Apache-2.0 |
| [SigLIP 2 ViT-B/32-256](https://huggingface.co/timm/ViT-B-32-SigLIP2-256) (Google) | 넣지 않음. 학습 때 교사 모델로만 사용 | Apache-2.0 |
| [Open Images V7](https://storage.googleapis.com/openimages/web/index.html) | 사진은 넣지 않음. 목록과 작가는 `data/attribution/openimages.csv` | 사진 CC BY 2.0, 라벨 CC BY 4.0 |
| 실제 메뉴판 사진 10장 | 사진은 넣지 않음. 출처는 `data/attribution/menu_photos.json` | CC BY 2.0 / CC BY-SA 2.0 |
| [전국통합식품영양성분정보(음식)](https://www.data.go.kr/data/15100070/standard.do) (식품의약품안전처) | 가공본 `data/dessertpick.db`, `public/data/catalog.json` | 이용허락범위 제한 없음 |
| [Geist](https://github.com/vercel/geist-font) | `app/fonts/Geist-Variable.woff2` | SIL OFL 1.1 (`app/fonts/OFL.txt`) |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | 설치할 때 npm 패키지에서 `public/ort`로 복사 | MIT |

Apache-2.0 전문은 [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt)에 있습니다.

앱 코드, 문어 캐릭터, 화면 디자인은 낙지 탕탕e 팀의 저작물입니다. 팀이 따로 라이선스를 정하지 않아 이 저장소에도 별도 사용 허락을 적지 않았습니다.
