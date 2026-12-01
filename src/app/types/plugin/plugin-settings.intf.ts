import type { VisualizationType } from '../visualization/visualization-type.intf'
import type {
    ScaleConfig,
    ReferenceLineConfig,
    AggregationMethod,
    StoredColorScheme
} from '../column/column-config.types'
import type { PropertyDefinition } from '../property/property-definition.types'
import type { WeekStartDay } from '../../../utils/date.utils'
import type { CaptureTarget } from './capture-target.types'

/**
 * Global preset for a property name pattern
 * Applied automatically when a property matches the pattern
 */
export interface PropertyVisualizationPreset {
    /** Unique ID for this preset */
    id: string
    /** Property name pattern (exact match, case-insensitive) */
    propertyNamePattern: string
    /** Visualization type to use */
    visualizationType: VisualizationType
    /** Optional scale configuration */
    scale?: ScaleConfig
    /** Optional color scheme: a chart or heatmap preset name */
    colorScheme?: StoredColorScheme
    /** Reference line configuration for cartesian charts */
    referenceLine?: ReferenceLineConfig
    /** How to combine multiple values within a time period (cartesian/bubble charts) */
    aggregationMethod?: AggregationMethod
}

/**
 * A user-defined filename date pattern (issue #139).
 * Written with `{{token}}` placeholders, e.g. `Journal {{date}}`.
 */
export interface FilenameDatePattern {
    /** Unique ID for this pattern */
    id: string
    /** Pattern using {{date}}, {{year}}, {{month}}, {{day}}, {{week}}, {{quarter}} and `*` */
    pattern: string
}

export interface PluginSettings {
    /**
     * Global visualization presets by property name
     * Applied automatically when a property name matches
     */
    visualizationPresets: PropertyVisualizationPreset[]

    /**
     * Animation duration in milliseconds
     * Controls how long visualization animations take to complete
     */
    animationDuration: number

    /**
     * Property definitions for capture/editing
     * Defines trackable properties with types, defaults, and constraints
     */
    propertyDefinitions: PropertyDefinition[]

    /**
     * Show confetti animation when completing property capture
     * Adds a fun celebration when all properties are saved
     */
    showConfettiOnCapture: boolean

    /**
     * Move to the next property in the capture modal right after a value is
     * picked from a dropdown, emoji button or checkbox. Off by default.
     */
    autoAdvanceOnPick: boolean

    /**
     * Show each property's description under its name in the quick-add panel.
     * Off by default, so the panel stays short.
     */
    showQuickAddDescriptions: boolean

    /**
     * First day of the week for week grouping and heatmap columns.
     * 0 = Sunday, 1 = Monday, 6 = Saturday. Defaults to Monday (issues #99, #162).
     */
    weekStartsOn: WeekStartDay

    /**
     * Custom filename date patterns, tried before the built-in ones when
     * resolving an entry's date from its filename (issue #139)
     */
    filenameDatePatterns: FilenameDatePattern[]

    /**
     * Maximum-contrast rendering: thick borders, strong colors, no dimmed
     * elements. For users who need high visibility (issue #137).
     */
    highContrast: boolean

    /**
     * Offer to create the note when capturing for a date that has none
     * (issue #160).
     *
     * Off by default. Writing new files into someone's vault is not something
     * a plugin should start doing on upgrade without being asked.
     */
    createMissingNotes: boolean

    /**
     * Id of the Obsidian Starter Kit note type that describes daily notes,
     * or an empty string when none is chosen (issue #160).
     *
     * A setting rather than a guess: matching a note type by name is fragile
     * across vault languages and renames, and picking the wrong one would
     * create notes in the wrong folder. Empty means the Starter Kit is skipped
     * and Periodic Notes is used instead.
     */
    dailyNoteTypeId: string

    /**
     * Named destinations other than the daily note (capture targets), e.g.
     * the day's strength session. Empty by default, which keeps every
     * property going to the daily note.
     */
    captureTargets: CaptureTarget[]

    /**
     * Which Starter Kit links were broken at the last load (sorted definition
     * ids and reasons, see `brokenLinksFingerprint`). The startup notice about
     * broken links only shows when this changes (issue #190). Empty: none.
     */
    starterKitBrokenLinks: string
}

export const DEFAULT_SETTINGS: PluginSettings = {
    visualizationPresets: [],
    animationDuration: 3000,
    propertyDefinitions: [],
    showConfettiOnCapture: true,
    autoAdvanceOnPick: false,
    showQuickAddDescriptions: false,
    weekStartsOn: 1,
    filenameDatePatterns: [],
    highContrast: false,
    createMissingNotes: false,
    dailyNoteTypeId: '',
    captureTargets: [],
    starterKitBrokenLinks: ''
}
