import type { TranslationDictionary } from "./types";

export const huDictionary: TranslationDictionary = {
  locale: "hu",
  bcp47: "hu-HU",
  app: {
    title: "Időjárás-eltérés Követő",
    loadingTitle: "Időjárás-eltérés Követő betöltése...",
    loadingAria: "Előrejelzési futások betöltése",
    errorPrefix: "Hiba az előrejelzés betöltésekor:",
    settingsDivider: "Grafikon mutatók és adatforrások beállításai",
    chartsCount: (charts, metrics, sources) =>
      `${charts} grafikon · ${metrics} mutató · ${sources} forrás`,
  },
  header: {
    locationToggleTitle:
      "Helyszín keresés, kedvencek és SQLite követés megnyitása vagy bezárása",
    timelineToggleTitle:
      "Idővonal időalap (napok/órák), kurzor ablak, vonalzó időtartam, lépésköz és mód beállítása",
    unitsAria: "Mértékegységek",
    languageAria: "Megjelenítési nyelv",
    share: "Megosztás",
    copied: "Másolva",
    shareTitle:
      "Megosztható URL másolása az aktuális helyszínnel, idővonallal, forrásokkal, mutatókkal, nyelvvel és vonalzó pozícióval",
    snapshots: "Pillanatképek",
    snapshotsTitle:
      "SQLite pillanatkép-tároló és egyedi adatbázis-csatlakozó megnyitása",
    themeAria: "Világos és sötét téma váltása",
    themeTitle: "Világos/sötét téma váltása",
    searchPlaceholder:
      "Város vagy koordináták keresése (pl. Budapest, Bécs, Oslo)...",
    nearMe: "Közelemben",
    nearMeTitle: "Böngésző helyzetmeghatározás használata",
    searchingLocations: "Helyszínek keresése...",
    noCitiesFound: "Nem található megfelelő település.",
    myLocation: "Saját helyzetem",
    save: "Mentés",
    saved: "Mentve",
    saveTitle: "Helyszín mentése helyben",
    unsaveTitle: "Eltávolítás a mentett helyszínek közül",
    trackSnapshots: "Pillanatképek követése",
    trackingSqlite: "SQLite követés aktív",
    trackTitle: "Város követése a helyi SQLite pillanatkép-gyűjtőben",
    captureNow: "Mentés most",
    polling: "Lekérés...",
    captureTitle: "MET Norway pillanatkép rögzítése SQLite-ba most",
    savedStripLabel: "Mentett:",
    livePageLink: "Élő / Debug",
    livePageLinkTitle:
      "Egyszerű élő előrejelzés és adatforrás-motor hibakereső aloldal megnyitása",
  },
  timeline: {
    panelTitle: "Idővonal és vonalzó beállításai",
    panelAria: "Idővonal ablak és vonalzó viselkedés beállításai",
    timebaseAria: "Előrejelzési grafikon időalapja",
    days: "Napok",
    hours: "Órák",
    dayShort: "n",
    hourShort: "ó",
    daysUnit: "nap",
    hoursUnit: "óra",
    reset: "Alaphelyzet",
    resetTitle: "Idővonal és vonalzó beállítások visszaállítása alapértelmezettre",
    beforeCursor: "Kurzor előtt",
    afterCursor: "Kurzor után",
    zeroCursor: "0 (Kurzor)",
    rulerSpan: "Vonalzó időtartama (visszatekintés)",
    rulerSpanHintDaily:
      "Hány napra visszamenőleg húzható a vonalzó (Open-Meteo Previous Runs 7 napig; Single Runs és SQLite tovább is).",
    rulerSpanHintHourly:
      "Hány órára visszamenőleg húzható a vonalzó az archivált futások és pillanatképek között.",
    rulerStep: "Vonalzó lépésköze",
    rulerStepHint:
      "1ó, 3ó, 6ó, 12ó vagy 1n lépésköz napi és órás előrejelzésnél is (a globális modellek 6 óránként, az Open-Meteo archívum 3–6 óránként, a MET Norway és SQLite akár óránként frissül).",
    rulerStepLabels: {
      "1h": "1ó",
      "3h": "3ó",
      "6h": "6ó",
      "12h": "12ó",
      "1d": "1n",
    },
    rulerStepDescriptions: {
      "1h": "Óránkénti (1ó) — legfinomabb csúsztatás (MET Norway / SQLite / aktív ciklus)",
      "3h": "3 óránkénti (3ó) — Open-Meteo Single Runs és regionális modellek",
      "6h": "6 óránkénti (6ó) — Globális NWP futások (00/06/12/18 UTC)",
      "12h": "12 óránkénti (12ó) — Fő szinoptikus ciklusok (00/12 UTC)",
      "1d": "Napi (1n) — Klasszikus napi lépések (0n, -1n, -2n, ...)",
    },
    rulerMode: "Vonalzó kurzor mód",
    fixedToday: "Rögzített ma",
    fixedTodayDesc:
      "A kurzor a mai napon marad; a csúszka a korábbi előrejelzési futásokat váltja ugyanazon naptári napokon.",
    asOfForecastDay: "Előrejelzési nap nézet",
    asOfForecastDayDesc:
      "A kurzor vizuálisan egy helyben marad, míg az idővonal a kiválasztott korábbi napra/órára tolódik — mintha akkor nyitottad volna meg az időjárás-alkalmazást.",
    totalLabel: (total, unit) => `Összesen: ${total} ${unit}`,
    cursorPreviewTitle: "Kurzor pozíciója a grafikonon",
  },
  scrubber: {
    aria: "Előrejelzés időutazó vonalzó",
    rulerLabel: "Vonalzó",
    noRuns: "Nincs elérhető futás",
    viewingAsOf: "Nézet időpontja:",
    issuedApprox: "Időpont:",
    sourceRun: "Aktív futás:",
    latest: "Legfrissebb",
    fixedTodayShort: "Rögzített ma",
    fixedTodayTitle:
      "A kurzor a mai napon marad; az előrejelzési görbe változik a csúszkával",
    asOfDayShort: "Akkori nézet",
    asOfDayTitle:
      "A kurzor egy helyben marad, és azt mutatja, amit azon a korábbi napon/órán láttál volna",
    rulerModeAria: "Vonalzó mód",
    earlier: "Korábbi",
    earlierTitle: "Lépés korábbi időpontra (Balra nyíl)",
    play: "Lejátszás",
    pause: "Szünet",
    playTitle: "Előrejelzés változásának lejátszása / szüneteltetése (Szóköz)",
    newer: "Újabb",
    newerTitle: "Lépés újabb időpontra (Jobbra nyíl)",
    speedTitle: "Lejátszási sebesség váltása",
    collapseFooterTitle: "Rétegek és mutatók elrejtése",
    expandFooterTitle: "Rétegek és mutatók megjelenítése",
    sliderAria: "Előrejelzés kibocsátási idejének csúsztatása",
    latestRef: "Legfrissebb ref.",
    observedActuals: "Mért adatok",
    runFan: "Futás-legyező",
    runFanTitle:
      "Halvány háttérgörbék megjelenítése az összes korábbi futásból",
    pinRun: "Futás rögzítése",
    pinnedClear: "Rögzítve (Törlés)",
    pinnedAt: (leadText) => `Rögzítve: ${leadText}`,
    pinTitle:
      "Aktuális futás rögzítése a grafikonon, amíg máshová húzod a vonalzót",
    unpinTitle: "Rögzített alapfutás törlése",
    avgDrift: (metricShort) => `Átl. ${metricShort} eltérés:`,
    avgDriftTitle: (metricLabel) =>
      `Átlagos eltolódás (Legfrissebb − Kiválasztott) ehhez: ${metricLabel}`,
    biggestFlip: (dateStr) => `Legnagyobb ugrás (${dateStr}):`,
    biggestFlipTitle:
      "Legnagyobb egyetlen napos/órás eltérés a kiválasztott és a legfrissebb előrejelzés között",
    pastMae: "Múltbeli MAE:",
    pastMaeTitle:
      "A kiválasztott futás átlagos abszolút hibája a mért adatokhoz képest",
    stability: "Stabilitás:",
    stabilityTitle:
      "0–100% következetességi pontszám az összes futás alapján (magasabb = stabilabb előrejelzés)",
  },
  chart: {
    sectionAria: "Szinkronizált időjárás-eltérés grafikonok",
    deltaLatest: "Δ Legfrissebb:",
    deltaLatestTitle: (metricLabel) =>
      `Átlagos eltérés a kiválasztott futástól a legfrissebbig (${metricLabel})`,
    mae: "MAE:",
    maeTitle: (metricLabel) =>
      `Átlagos abszolút hiba a mért adatokhoz képest (${metricLabel})`,
    stability: "Stabilitás:",
    stabilityTitle: (metricLabel) =>
      `Következetességi pontszám a korábbi futások között (${metricLabel}, 0–100%)`,
    noDataPrefix: "Nincs adat ehhez:",
    noDataSuffix:
      "a kiválasztott időjárási forrás(ok)ból. Próbáld meg bekapcsolni a Best Match vagy GFS forrást.",
    now: "Most",
    nowD0: "Most (0n)",
    realNow: "Valós most",
    badgeObserved: "MÉRT",
    badgeForecast: "ELŐREJELZÉS",
    badgeBeforeRun: "FUTÁS ELŐTT",
    badgePastForecast: "MÚLTBELI ELŐREJELZÉS",
    observedActual: "Mért adat",
    actualShort: "Mért",
    scrubbedTag: "Kiválasztott",
    latestRef: "Legfrissebb ref.",
    pinnedRun: "Rögzített futás",
    pinnedBaseline: "Rögzített alapvonal",
    combinedDesc: (names) => `Közös tengelyen: ${names}`,
  },
  metricsPanel: {
    aria: "Mennyiségi mutatók szűrése",
    title: (active, total) => `Mennyiségi mutatók (${active}/${total})`,
    summary: (charts, combined) =>
      `${charts} grafikon · ${
        combined ? "Azonos egységek együtt" : "Külön grafikonok"
      }`,
    sameUnitsCombined: "Azonos egységek együtt",
    splitCharts: "Külön grafikonok",
    combineTitle:
      "Azonos mértékegységű mutatók (pl. Max/Min/Hőérzet hőmérséklet) összevonása egy grafikonra",
    oneColWide: "1 oszlopos",
    twoColGrid: "2 oszlopos",
    layoutTitle: "Váltás 1 oszlopos széles és 2 oszlopos rácsnézet között",
    allSupported: "Összes támogatott",
    groupByCategory: "Kategóriák szerint",
    compactChips: "Kompakt nézet",
    filterPlaceholder: "Mutatók keresése...",
    pickerHint:
      'Az azonos mértékegységű mutatók automatikusan egy grafikonra kerülnek, ha az „Azonos egységek együtt” aktív.',
    unsupportedHint: "A jelenleg kiválasztott források nem szolgáltatják",
    presets: {
      core: "Alap",
      thermal: "Összes hőm.",
      precipitation: "Csapadék",
      wind: "Szél",
      atmosphere: "Légkör",
      radiation: "Nap és UV",
    },
    categories: {
      thermal: "Hőmérséklet",
      precipitation: "Csapadék",
      wind: "Szél",
      atmosphere: "Légkör és égbolt",
      radiation: "Sugárzás és UV",
    },
  },
  sourcesPanel: {
    aria: "Előrejelzési források és modellek",
    title: "Időjárás-modellek és adatforrások",
    singleModeShort: "Egy forrás",
    compareModeShort: "Összehasonlítás",
    singleView: "Egy forrás",
    compareMultiple: "Több összehasonlítása",
    modeAria: "Forrásválasztás módja",
    instantTag: "Azonnali 7 nap",
    sqlitePollerTag: "SQLite gyűjtő",
    skeletonDemoTag: "Demó sablon",
    runsCount: (n) => `${n} futás`,
    snapsCount: (n) => `${n} pillanatkép`,
    descriptions: {
      open_meteo_best:
        "A legnagyobb felbontású regionális és globális NWP modellek kombinációja azonnali 7 napos előzményekkel és 3ó/6ó archivált futásokkal.",
      open_meteo_ecmwf:
        "Az Európai Középtávú Időjárás-előrejelző Központ (ECMWF) globális IFS modellje azonnali 7 napos előzményekkel és 6 órás archív futásokkal.",
      open_meteo_gfs:
        "Amerikai NOAA Global Forecast System modell azonnali 7 napos előzményekkel és 6 órás archív futásokkal.",
      open_meteo_icon:
        "Német Meteorológiai Szolgálat (DWD) ICON modellje azonnali 5 napos előzményekkel és 6 órás archív futásokkal.",
      met_norway:
        "Norvég Meteorológiai Intézet (Yr.no) Locationforecast 2.0. Az élő óránkénti frissítések automatikusan mentődnek a helyi SQLite tárolóba.",
      hungaromet:
        "Hivatalos HungaroMet (met.hu) 7 napos települési előrejelzés 6 órás bontásban (01/07/13/19 helyi idő). Csak magyarországi településekre; a pillanatképek SQLite-ba mentődnek.",
      hungaromet_odp:
        "Hivatalos HungaroMet Nyílt Adattár (odp.met.hu) órás automata mérőállomás-észlelések Magyarországra (a legközelebbi állomás elmúlt ~36 órás mért adatai).",
      custom_db_skeleton:
        "Bővíthető demó csatlakozó, amely saját ütemezett adatgyűjtőhöz és adatbázishoz köthető.",
    },
  },
  snapshotDrawer: {
    aria: "SQLite pillanatkép-tároló és egyedi adatbázis csatlakozó",
    title: "SQLite pillanatkép-tároló és egyedi DB bővítmény",
    pollAllTracked: "Összes követett lekérése",
    pollingAll: "Lekérés folyamatban...",
    close: "Bezárás",
    intro:
      "Az élő MET Norway futások automatikusan mentődnek a data/snapshots.db fájlba (Node 22 node:sqlite), a kibocsátási időpont alapján deduplikálva. A követett városok háttérben is ütemezetten frissülnek. Saját külső adatbázis csatlakoztatásához implementáld a CustomDatabaseConnector osztályt a src/lib/providers/custom-db-skeleton.ts fájlban.",
    trackedLocationsTitle: (count) => `Követett helyszínek (${count})`,
    noTracked:
      'Még nincs követett város. Nyisd meg a helyszín keresőt, és kattints a „Pillanatképek követése” gombra az ütemezett SQLite mentéshez.',
    colCity: "Város",
    colCoords: "Koordináták",
    colSnapshots: "Pillanatképek",
    colLastPolled: "Utolsó lekérés (UTC)",
    never: "Még soha",
    untrackTitle: "Követés leállítása ennél a helyszínnél",
    recentSnapshotsTitle: (count) => `Legutóbbi rögzített pillanatképek (${count})`,
    noSnapshots:
      'Még nincs tárolt pillanatkép. Kapcsold be a MET Norway forrást, vagy kattints a „Mentés most” gombra.',
    colLocationKey: "Helyszín kulcs",
    colProvider: "Forrás",
    colGranularity: "Időalap",
    colIssuedAt: "Kibocsátva (UTC)",
    colCapturedAt: "Rögzítve (UTC)",
    colPoints: "Pontok",
  },
  metrics: {
    temperature_2m: {
      label: "Levegő hőmérséklet (2m)",
      shortLabel: "Hőm.",
      description:
        "2 méteres magasságban mért levegő-hőmérséklet (napi nézetben napi átlag).",
    },
    temperature_2m_max: {
      label: "Napi maximum hőmérséklet",
      shortLabel: "Max. hőm.",
      description: "A napra előrejelzett legmagasabb 2 méteres hőmérséklet.",
    },
    temperature_2m_min: {
      label: "Napi minimum hőmérséklet",
      shortLabel: "Min. hőm.",
      description: "A napra előrejelzett legalacsonyabb 2 méteres hőmérséklet.",
    },
    apparent_temperature: {
      label: "Hőérzet",
      shortLabel: "Hőérzet",
      description:
        "Érzékelt hőmérséklet a szél, a páratartalom és a napsugárzás figyelembevételével.",
    },
    dew_point_2m: {
      label: "Harmatpont (2m)",
      shortLabel: "Harmatpont",
      description:
        "Az a hőmérséklet, amelyen a levegő telítődik és megindul a páralecsapódás.",
    },
    precipitation: {
      label: "Összes csapadék",
      shortLabel: "Csapadék",
      description:
        "Teljes folyékony egyenértékű csapadék (eső + zápor + hó).",
    },
    precipitation_probability: {
      label: "Csapadék valószínűsége",
      shortLabel: "Csap. esély",
      description: "Mérhető csapadék kialakulásának valószínűsége az időszakban.",
    },
    rain: {
      label: "Eső mennyisége",
      shortLabel: "Eső",
      description: "Folyékony eső mennyisége (havazás nélkül).",
    },
    snowfall: {
      label: "Havazás",
      shortLabel: "Hó",
      description: "Lehulló hó vastagsága.",
    },
    wind_speed_10m: {
      label: "Szélsebesség (10m)",
      shortLabel: "Szél",
      description:
        "Állandósult szélsebesség 10 méteres magasságban (napi nézetben napi maximum).",
    },
    wind_gusts_10m: {
      label: "Széllökések (10m)",
      shortLabel: "Széllökés",
      description: "Csúcs széllökés 10 méteres magasságban.",
    },
    wind_direction_10m: {
      label: "Szélirány (10m)",
      shortLabel: "Szélirány",
      description:
        "Meteorológiai szélirány (0° = Észak, 90° = Kelet, 180° = Dél).",
    },
    relative_humidity_2m: {
      label: "Relatív páratartalom",
      shortLabel: "Páratartalom",
      description: "Relatív levegő-páratartalom 2 méteres magasságban.",
    },
    cloud_cover: {
      label: "Teljes felhőzet",
      shortLabel: "Felhőzet",
      description: "Az égbolt felhővel borított aránya.",
    },
    cloud_cover_low: {
      label: "Alacsony felhőzet",
      shortLabel: "Alacsony felhő",
      description: "Felhőborítottság ~3 km magasság alatt.",
    },
    cloud_cover_mid: {
      label: "Középszintű felhőzet",
      shortLabel: "Közepes felhő",
      description: "Felhőborítottság ~3 km és ~8 km magasság között.",
    },
    cloud_cover_high: {
      label: "Magas felhőzet",
      shortLabel: "Magas felhő",
      description: "Felhőborítottság ~8 km magasság felett.",
    },
    surface_pressure: {
      label: "Légnyomás",
      shortLabel: "Légnyomás",
      description: "Felszíni légköri nyomás.",
    },
    visibility: {
      label: "Látástávolság",
      shortLabel: "Látótáv",
      description: "Vízszintes légköri látástávolság.",
    },
    uv_index: {
      label: "UV-index",
      shortLabel: "UV",
      description: "Ultraibolya napsugárzási csúcsindex.",
    },
    shortwave_radiation: {
      label: "Napsugárzás",
      shortLabel: "Sugárzás",
      description: "Globális vízszintes rövidhullámú napsugárzás.",
    },
  },
  groupTitles: {
    temperature: "Hőmérséklet",
    liquid_precip: "Csapadék (folyékony)",
    snowfall: "Havazás",
    wind_speed: "Szélsebesség és széllökések",
    wind_direction: "Szélirány",
    percentage: "Felhőzet, páratartalom és csapadékesély",
    cloud_cover_only: "Felhőzet",
    pressure: "Légnyomás",
    visibility: "Látástávolság",
    uv_index: "UV-index",
    radiation: "Napsugárzás",
  },
  livePage: {
    title: "Élő előrejelzés és forrás-hibakereső",
    subtitle:
      "Egyszerű élő előrejelzési nézet és motor-kimenet vizsgáló egy függetlenül kiválasztott adatforráshoz.",
    backToTracker: "Eltérés-követő",
    refresh: "Frissítés",
    refreshing: "Betöltés...",
    sourceSelectorLabel: "Független adatforrás",
    currentConditions: "Aktuális élő értékek",
    asOfPoint: "Időpont:",
    forecastTableTitle: "Élő előrejelzési táblázat",
    noPoints: "Ez az adatforrás nem adott vissza előrejelzési pontokat.",
    colTime: "Időpont",
    colTemp: "Hőm.",
    colTempRange: "Min / Átl. / Max",
    colFeelsLike: "Hőérzet",
    colPrecip: "Csap. / Esély",
    colWind: "Szél / Lökés",
    colHumidity: "Pára",
    colClouds: "Felhőzet",
    colPressure: "Légnyomás",
    nowTag: "MOST",
    debugSectionTitle: "Motor hibakereső (Debug)",
    debugSubtitle:
      "Normalizált forrás-kimenet, válaszidő, támogatott vs. kitöltött mutatók és nyers JSON ellenőrzése.",
    statusLabel: "Állapot",
    latencyLabel: "Válaszidő",
    runIdLabel: "Legfrissebb futás ID",
    issuedAtLabel: "Kibocsátva (UTC)",
    sourceKindLabel: "Forrás típus",
    runsInBundleLabel: "Visszaadott futások",
    pointsReturnedLabel: "Megjelenített pontok",
    snapshotsLabel: "SQLite mentések",
    coverageTitle: "Mutató lefedettségi mátrix",
    colMetric: "Mutató kulcs",
    colDeclared: "Deklarált",
    colPopulated: "Kitöltve",
    colCurrent: "Aktuális érték",
    colMinMax: "Min / Max",
    yes: "Igen",
    no: "Nem",
    missingWarning: "Deklarált, de minden érték null",
    rawJsonTitle: "Nyers motor JSON válasz",
    copyJson: "JSON másolása",
    copiedJson: "JSON másolva",
    showAllRows: (total) => `Összes (${total}) sor megjelenítése`,
    showCompactRows: "Csak az első 24 sor",
  },
};
