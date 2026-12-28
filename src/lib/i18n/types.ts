import type { MeasurementGroupId } from "@/lib/domain/metrics";
import type {
  Locale,
  MetricCategory,
  MetricKey,
  ProviderId,
  RulerStep,
} from "@/lib/domain/types";

export interface LocaleOption {
  code: Locale;
  shortLabel: string;
  nativeName: string;
  bcp47: string;
}

export const SUPPORTED_LOCALES: LocaleOption[] = [
  { code: "en", shortLabel: "EN", nativeName: "English", bcp47: "en-US" },
  { code: "hu", shortLabel: "HU", nativeName: "Magyar", bcp47: "hu-HU" },
];

export interface MetricTranslation {
  label: string;
  shortLabel: string;
  description: string;
}

export interface TranslationDictionary {
  locale: Locale;
  bcp47: string;
  app: {
    title: string;
    loadingTitle: string;
    loadingAria: string;
    errorPrefix: string;
    settingsDivider: string;
    chartsCount: (charts: number, metrics: number, sources: number) => string;
  };
  header: {
    locationToggleTitle: string;
    timelineToggleTitle: string;
    unitsAria: string;
    languageAria: string;
    share: string;
    copied: string;
    shareTitle: string;
    snapshots: string;
    snapshotsTitle: string;
    themeAria: string;
    themeTitle: string;
    searchPlaceholder: string;
    nearMe: string;
    nearMeTitle: string;
    searchingLocations: string;
    noCitiesFound: string;
    myLocation: string;
    save: string;
    saved: string;
    saveTitle: string;
    unsaveTitle: string;
    trackSnapshots: string;
    trackingSqlite: string;
    trackTitle: string;
    captureNow: string;
    polling: string;
    captureTitle: string;
    savedStripLabel: string;
    livePageLink: string;
    livePageLinkTitle: string;
  };
  timeline: {
    panelTitle: string;
    panelAria: string;
    timebaseAria: string;
    days: string;
    hours: string;
    dayShort: string;
    hourShort: string;
    daysUnit: string;
    hoursUnit: string;
    reset: string;
    resetTitle: string;
    beforeCursor: string;
    afterCursor: string;
    zeroCursor: string;
    rulerSpan: string;
    rulerSpanHintDaily: string;
    rulerSpanHintHourly: string;
    rulerStep: string;
    rulerStepHint: string;
    rulerStepLabels: Record<RulerStep, string>;
    rulerStepDescriptions: Record<RulerStep, string>;
    rulerMode: string;
    fixedToday: string;
    fixedTodayDesc: string;
    asOfForecastDay: string;
    asOfForecastDayDesc: string;
    totalLabel: (total: number, unit: string) => string;
    cursorPreviewTitle: string;
  };
  scrubber: {
    aria: string;
    rulerLabel: string;
    noRuns: string;
    viewingAsOf: string;
    issuedApprox: string;
    sourceRun: string;
    latest: string;
    fixedTodayShort: string;
    fixedTodayTitle: string;
    asOfDayShort: string;
    asOfDayTitle: string;
    rulerModeAria: string;
    earlier: string;
    earlierTitle: string;
    play: string;
    pause: string;
    playTitle: string;
    newer: string;
    newerTitle: string;
    speedTitle: string;
    collapseFooterTitle: string;
    expandFooterTitle: string;
    sliderAria: string;
    latestRef: string;
    observedActuals: string;
    runFan: string;
    runFanTitle: string;
    pinRun: string;
    pinnedClear: string;
    pinnedAt: (leadText: string) => string;
    pinTitle: string;
    unpinTitle: string;
    avgDrift: (metricShort: string) => string;
    avgDriftTitle: (metricLabel: string) => string;
    biggestFlip: (dateStr: string) => string;
    biggestFlipTitle: string;
    pastMae: string;
    pastMaeTitle: string;
    stability: string;
    stabilityTitle: string;
  };
  chart: {
    sectionAria: string;
    deltaLatest: string;
    deltaLatestTitle: (metricLabel: string) => string;
    mae: string;
    maeTitle: (metricLabel: string) => string;
    stability: string;
    stabilityTitle: (metricLabel: string) => string;
    noDataPrefix: string;
    noDataSuffix: string;
    now: string;
    nowD0: string;
    realNow: string;
    badgeObserved: string;
    badgeForecast: string;
    badgeBeforeRun: string;
    badgePastForecast: string;
    observedActual: string;
    actualShort: string;
    scrubbedTag: string;
    latestRef: string;
    pinnedRun: string;
    pinnedBaseline: string;
    combinedDesc: (names: string) => string;
  };
  metricsPanel: {
    aria: string;
    title: (active: number, total: number) => string;
    summary: (charts: number, combined: boolean) => string;
    sameUnitsCombined: string;
    splitCharts: string;
    combineTitle: string;
    oneColWide: string;
    twoColGrid: string;
    layoutTitle: string;
    allSupported: string;
    groupByCategory: string;
    compactChips: string;
    filterPlaceholder: string;
    pickerHint: string;
    unsupportedHint: string;
    presets: Record<string, string>;
    categories: Record<MetricCategory, string>;
  };
  sourcesPanel: {
    aria: string;
    title: string;
    singleModeShort: string;
    compareModeShort: string;
    singleView: string;
    compareMultiple: string;
    modeAria: string;
    instantTag: string;
    sqlitePollerTag: string;
    skeletonDemoTag: string;
    runsCount: (n: number) => string;
    snapsCount: (n: number) => string;
    descriptions: Record<ProviderId, string>;
  };
  snapshotDrawer: {
    aria: string;
    title: string;
    pollAllTracked: string;
    pollingAll: string;
    close: string;
    intro: string;
    trackedLocationsTitle: (count: number) => string;
    noTracked: string;
    colCity: string;
    colCoords: string;
    colSnapshots: string;
    colLastPolled: string;
    never: string;
    untrackTitle: string;
    recentSnapshotsTitle: (count: number) => string;
    noSnapshots: string;
    colLocationKey: string;
    colProvider: string;
    colGranularity: string;
    colIssuedAt: string;
    colCapturedAt: string;
    colPoints: string;
  };
  metrics: Record<MetricKey, MetricTranslation>;
  groupTitles: Record<MeasurementGroupId, string> & { cloud_cover_only: string };
  livePage: {
    title: string;
    subtitle: string;
    backToTracker: string;
    refresh: string;
    refreshing: string;
    sourceSelectorLabel: string;
    currentConditions: string;
    asOfPoint: string;
    forecastTableTitle: string;
    noPoints: string;
    colTime: string;
    colTemp: string;
    colTempRange: string;
    colFeelsLike: string;
    colPrecip: string;
    colWind: string;
    colHumidity: string;
    colClouds: string;
    colPressure: string;
    nowTag: string;
    debugSectionTitle: string;
    debugSubtitle: string;
    statusLabel: string;
    latencyLabel: string;
    runIdLabel: string;
    issuedAtLabel: string;
    sourceKindLabel: string;
    runsInBundleLabel: string;
    pointsReturnedLabel: string;
    snapshotsLabel: string;
    coverageTitle: string;
    colMetric: string;
    colDeclared: string;
    colPopulated: string;
    colCurrent: string;
    colMinMax: string;
    yes: string;
    no: string;
    missingWarning: string;
    rawJsonTitle: string;
    copyJson: string;
    copiedJson: string;
    showAllRows: (total: number) => string;
    showCompactRows: string;
  };
}
