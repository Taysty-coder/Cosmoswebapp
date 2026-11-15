# COSMO · AURA Earth Detective

An interactive 3D web platform that investigates how Earth's systems are changing,
using NASA open data. Built for the NASA hackathon challenge
**"Be a Detective Investigating Trends of Change in Earth Systems"**.

The user picks a study area on a 3D Earth, examines how temperature, precipitation
and vegetation have changed over time, compares it with another area, and asks
**AURA** (named ASTRA in the code and docs), an AI assistant that explains the computed findings with their evidence
and suggests the next analysis to run.

> AURA does not calculate anything. Python computes every number; the language
> model only chooses from a fixed set of analysis tools and explains their results.

*Türkçe özet aşağıdadır: [Türkçe](#türkçe-özet).*

## What it does

| Module | What you see | Data |
|---|---|---|
| **Study areas** | Six fixed areas in Türkiye on a 3D globe; monthly anomalies, trends with confidence intervals, side-by-side comparison of two areas | NASA POWER, MODIS |
| **Findings** | Every computed finding in one list, with unit, period, sample size and source; significant trends are marked | NASA POWER, MODIS |
| **AURA** | Chat panel available on every page; answers cite finding IDs and offer clickable suggestion cards that open the matching analysis | Computed findings |
| **Country CO₂** | Fossil and industry CO₂ for Türkiye, China, Egypt and the USA; total and per capita; 10/20/30 % reduction arithmetic | Our World in Data / Global Carbon Budget |
| **Future Lab** | Climate model projections for one sample box per country, 5 models, 3 SSP scenarios, 2030–2100 | NASA NEX-GDDP-CMIP6 |
| **Astronomy calendar** | Upcoming sky events and rocket launches | Built-in event catalogue; launches from Launch Library 2 (The Space Devs), not a NASA product |

The six study areas are Ankara (south of Gölbaşı), Denizli (Sarayköy plain),
Antalya (Aksu plain), Trabzon (inland), Şanlıurfa (Harran plain) and Bursa (Nilüfer).

### Example finding

Over 2001–2025, NASA POWER 2 m temperature shows a significant warming trend in
both Antalya (+0.61 °C per decade) and Trabzon (+0.68 °C per decade). Precipitation
trends in the same two areas are not statistically significant, and the platform
says so instead of reporting "no change".

## Data sources

| Source | Product | Variables | Period used |
|---|---|---|---|
| [NASA POWER](https://power.larc.nasa.gov/) | Monthly point API | `T2M` (2 m temperature), `PRECTOTCORR` (precipitation) | 2001–2025 |
| [MODIS Terra](https://modis.ornl.gov/) | MOD13Q1 Collection 6.1, ORNL DAAC API | NDVI with quality bands | 2019–2025 |
| [NASA NEX-GDDP-CMIP6](https://www.nccs.nasa.gov/services/data-collections/land-based-products/nex-gddp-cmip6) | Downscaled climate projections | Near-surface temperature | 1995–2014 reference, 2030–2100 |
| [Our World in Data](https://github.com/owid/co2-data) | CO₂ and Greenhouse Gas Emissions (Global Carbon Budget) | Fossil and industry CO₂ | 2001–2025 |

The CO₂ module is not a NASA product and is labelled as such in the interface.

## Method

- **Trends:** ordinary least squares with HAC (autocorrelation-robust) standard
  errors and Bonferroni correction across the tested series.
- **Relationships:** computed on series with seasonality and trend removed, over
  common months only. Correlation is never presented as causation.
- **Missing data:** never filled with zeros and never interpolated.
- **MODIS quality:** pixels are filtered with the quality bands; the share of
  valid pixels is stored with each value.
- **Thresholds** live in configuration files and are fixed before looking at results.

## Limitations

These are stated in the interface as well.

- NASA POWER is reanalysis and model based, on a coarse grid cell. It is not a
  station measurement. MODIS is 250 m pixels. The two are not the same scale.
- A study area name is a label for a point, not an administrative-area average.
- NDVI covers only 2019–2025. That is too short for the platform's 15-year trend
  requirement, so no long-term NDVI trend is published. After quality filtering,
  Antalya has 19 valid months out of 84.
- Future Lab values are model projections for one sample box inside each
  country. They are not country averages and not forecasts.
- The number check on AURA's answers compares figures with the computed
  evidence. It is not a guarantee that an answer is correct in meaning.
- The interface language is Turkish.

## Run it locally

Requirements: Python and Node.js. Tested with Python 3.13 and Node.js 24.

The processed data needed to run the app (three small SQLite files and the
quality report, under `backend/data/`) is included in the repository, so no
download step is required.

### Windows, one step

1. Install [Python](https://www.python.org/downloads/) (tick "Add python.exe to
   PATH" in the installer) and [Node.js](https://nodejs.org/) LTS.
2. On GitHub choose **Code → Download ZIP** and extract it. Keep the folder in a
   short path such as `C:\Cosmoswebapp`; very long paths can break the Python
   package installation on Windows.
3. Double-click `baslat.bat`.

The script creates the Python environment, installs both sides, starts the two
servers in their own windows and opens http://localhost:5173. The first run needs
an internet connection and takes a few minutes. It uses ports 8000 and 5173 and
closes anything already listening on them. To stop the app, close the two
terminal windows.

### Manual

Backend:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env          # macOS/Linux: cp .env.example .env
uvicorn app.main:app --port 8000
```

Frontend, in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173.

### AURA needs a Gemini API key

Put your own key in `backend/.env` as `GEMINI_API_KEY`. Without a key, the 3D
scene, the charts, the comparisons and the findings all work; only the AURA chat
is unavailable. The key stays on the backend and is never sent to the browser.

### Tests

```bash
cd backend
pip install -r requirements-dev.txt
pytest
```

```bash
cd frontend
npm test
npm run build
```

### Rebuilding the data from the sources

Optional. Raw responses are not stored in the repository.

```bash
cd backend
python -m app.data.fetch         # NASA POWER and MODIS
python -m app.emissions.fetch    # Our World in Data CO2
python -m app.climate.ingest     # NEX-GDDP-CMIP6, needs requirements-climate.txt
```

## Architecture

```
frontend/   React + TypeScript + Vite, Three.js (React Three Fiber), Zustand, Tailwind
backend/    Python + FastAPI, NumPy, SciPy, statsmodels, SQLite
docs/       Scope, method, validation and demo notes (Turkish)
```

- One persistent 3D canvas and one shared store; the globe, the charts and AURA
  read the same selection.
- Each data product has its own adapter and cache, so one source failing does not
  stop the others.
- The language model (Google Gemini, function calling) can only call predefined
  tools. Inputs are validated on the backend. It cannot run SQL, shell or code.

More detail: [`docs/PROJECT_SCOPE.md`](docs/PROJECT_SCOPE.md) for scope,
[`docs/PHASE2_NASA_ANALYSIS.md`](docs/PHASE2_NASA_ANALYSIS.md) for the method and
[`docs/FAZ6_DEMO.md`](docs/FAZ6_DEMO.md) for the three-minute demo.

## Credits and licences

- Code: MIT, see [`LICENSE`](LICENSE).
- Earth textures: NASA Blue Marble, Black Marble and Visible Earth imagery. Details
  in [`frontend/public/textures/SOURCES.md`](frontend/public/textures/SOURCES.md).
- Astronaut model: NASA 3D Resources. Details in
  [`frontend/public/models/SOURCES.md`](frontend/public/models/SOURCES.md).
- NASA POWER and MODIS data: NASA Langley Research Center POWER Project and
  ORNL DAAC.
- NEX-GDDP-CMIP6: NASA Center for Climate Simulation; the files used carry a
  CC-BY-SA 4.0 licence field.
- CO₂ data: Our World in Data, based on the Global Carbon Budget, CC BY 4.0.

NASA does not endorse this project.

---

## Türkçe özet

**AURA Dünya Dedektifi**, NASA açık verileriyle Dünya sistemlerindeki değişimi
inceleyen etkileşimli bir 3B web platformudur. Kullanıcı 3B Dünya üzerinde bir
çalışma alanı seçer; sıcaklık, yağış ve bitki örtüsünün zaman içindeki değişimini
inceler, başka bir alanla karşılaştırır ve AURA'dan kanıta bağlı açıklama ile
araştırma önerileri alır.

- Bütün sayıları Python hesaplar; yapay zekâ yalnızca tanımlı analiz araçlarını
  seçer ve sonuçları açıklar.
- Veriler: NASA POWER (sıcaklık, yağış), MODIS MOD13Q1 (NDVI), NASA
  NEX-GDDP-CMIP6 (iklim projeksiyonu) ve Our World in Data (ülke CO₂).
- Çalıştırmak için Windows'ta `baslat.bat` yeterlidir; site
  http://localhost:5173 adresinde açılır. AURA sohbeti için `backend/.env`
  dosyasına kendi `GEMINI_API_KEY` değerinizi yazın.
- Sınırlamalar yukarıdaki "Limitations" bölümünde ve arayüzde belirtilmiştir.
