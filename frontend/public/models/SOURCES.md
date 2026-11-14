# Model kaynakları

| Dosya | Kaynak | Not |
|---|---|---|
| `astronaut.glb` | NASA 3D Resources, "Astronaut" — https://github.com/nasa/NASA-3D-Resources/tree/master/3D%20Models/Astronaut (dosya: `Astronaut.glb`) | Değiştirilmeden kullanılır. Tek parça ağ, iskeleti ve animasyonu yok. Draco sıkıştırmalı ve WebP dokulu. |

`public/draco/` altındaki çözücü dosyaları `three` paketinden
(`examples/jsm/libs/draco/gltf/`) kopyalanmıştır; modelin Draco sıkıştırmasını
açmak için gerekir ve ağdan indirilmez.

Model dosyası yoksa ya da yüklenemezse sahnede tel kafes bir yer tutucu ve
"Placeholder — astronaut model missing" etiketi görünür.
