// Color utilities
export {
    HEATMAP_PRESETS,
    getHeatmapColor,
    getColorLevelForValue,
    DEFAULT_CHART_COLORS,
    CHART_COLORS_HEX,
    BOOLEAN_COLORS,
    getChartColor,
    getColorWithAlpha,
    generateGradient,
    isDarkTheme,
    getThemeAwareHeatmapColors,
    applyHeatmapColorScheme,
    getBooleanColor,
    CHART_COLOR_PRESETS,
    CHART_COLOR_SCHEMES,
    COLOR_SCHEME_OPTIONS,
    HEATMAP_COLOR_SCHEME_OPTIONS,
    HEATMAP_SCHEME_AUTO,
    COLORBLIND_SAFE_PALETTE,
    getChartColorScheme,
    asChartColorScheme,
    resolveHeatmapCellColor,
    isDiscreteHeatmapScheme,
    normalizeHeatmapColorScheme,
    createDefaultDiscreteScheme,
    nextDiscreteEntryColor,
    getValueMatchedSegmentColors,
    setHighContrastMode,
    isHighContrastMode,
    resolveEffectiveHeatmapScheme,
    HIGH_CONTRAST_CHART_PALETTE,
    HIGH_CONTRAST_HEATMAP_SCHEME
} from './color.utils'
export type { ChartColorScheme, HeatmapPresetName } from './color.utils'

// Polarity utilities (issue #21)
export {
    readPolarity,
    resolveTrendSentiment,
    describeTrendSentiment,
    polarityHeatmapPreset
} from './polarity.utils'
export type { TrendDirection, TrendSentiment } from './polarity.utils'

// Emoji mapping utilities (issue #22)
export {
    parseEmojiKey,
    isValidEmojiKey,
    resolveValueEmoji,
    findEmojiEntry,
    formatValueWithEmoji,
    listEmojiEntries
} from './emoji-mapping.utils'
export type { ParsedEmojiKey, EmojiEntry } from './emoji-mapping.utils'

// Async helpers
export { createCoalescingWriter } from './write-queue.utils'

// Date utilities
export {
    isValidDate,
    getISOWeekNumber,
    getQuarter,
    addDays,
    addWeeks,
    addMonths,
    isSameDay,
    isSameWeek,
    isSameMonth,
    isSameQuarter,
    isSameYear,
    startOfDay,
    startOfWeek,
    startOfMonth,
    startOfQuarter,
    startOfYear,
    getWeeksBetween,
    formatDateForInput,
    formatNowForInput,
    formatDateISO,
    formatDateByGranularity,
    getMonthName,
    formatFileTitleWithWeekday,
    getTimeFrameDateRange,
    isDateInTimeFrame,
    setWeekStartDay,
    getWeekStartDay,
    isWeekStartDay,
    WEEK_START_DAYS
} from './date.utils'
export type { TimeFrameDateRange, WeekStartDay } from './date.utils'

// Filename date parsing utilities (built-in + user-configured patterns)
export {
    FILENAME_DATE_TOKENS,
    compileFilenameDatePattern,
    validateFilenameDatePattern,
    renderFilenameDatePatternExample,
    matchFilenameDatePattern,
    parseDateFromFilename,
    parseDateFromPath,
    setCustomFilenameDatePatterns,
    getCustomFilenameDatePatterns,
    getDateFromISOWeek,
    renderDateTokens
} from './filename-date.utils'

// Periodic note path resolution (issue #160)
export {
    DEFAULT_BASENAME_FORMAT,
    resolveStarterKitTarget,
    resolvePeriodicNotesTarget,
    folderAncestry,
    isTargetDiscoverable,
    buildNoteTarget
} from './periodic-note-path.utils'
export type {
    ResolvedNoteTarget,
    MomentFormatter,
    StarterKitNoteTarget,
    PeriodicNotesNoteTarget
} from './periodic-note-path.utils'
export type {
    FilenameDateTokenName,
    FilenameDateTokenDefinition,
    CompiledFilenameDatePattern,
    FilenameDatePatternCompilation,
    FilenameDateMatchOrigin,
    ParsedFilenameDate
} from './filename-date.utils'

// DOM utilities
export {
    CSS_CLASS,
    CSS_SELECTOR,
    DATA_ATTR,
    DATA_ATTR_FULL,
    prefersReducedMotion,
    setCssProps,
    getEventElement
} from './dom.utils'

// Logging utilities
export { log } from './log.utils'

// Validation utilities
export {
    isEmpty,
    validateText,
    validateNumber,
    validateBoolean,
    validateDate,
    validateDatetime,
    validateList,
    validateTags,
    parseListValue,
    parseTagsValue,
    // Input blocking utilities
    isValidNumberKeystroke,
    clampToRange,
    sanitizeNumberPaste,
    isInAllowedValues,
    isTagAllowed,
    setupNumberInputBlocking
} from './validation.utils'

// Value extraction utilities
export {
    extractNumber,
    extractNumberWithMapping,
    resolveValueLabel,
    resolveValueLabels,
    isBlankValue,
    extractBoolean,
    extractDate,
    extractDisplayLabel,
    extractList,
    isDateLike,
    extractPropertyName
} from './value.utils'

// Export utilities (CSV / image export)
export { toCsv, sanitizeFilename } from './export.utils'
export { minOf, maxOf } from './number.utils'

// Value display formats (3.4.0)
export {
    isDurationFormat,
    formatSecondsAsDuration,
    formatMinutesAsDuration,
    formatPlainNumber,
    formatValue,
    durationTickStep,
    niceNumberStep,
    axisStep,
    DURATION_MAX_INTERVALS,
    formatAmount,
    formatTargetAmount
} from './value-format.utils'
