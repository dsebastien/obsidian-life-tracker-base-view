/**
 * Describes what changed in settings to enable targeted updates
 */
export type SettingsChangeInfo =
    | { type: 'preset-updated'; presetId: string }
    | { type: 'preset-added'; presetId: string }
    | { type: 'preset-deleted'; presetId: string }
    | { type: 'animation-duration-changed' }
    | { type: 'property-definitions-changed' }
    // `data.json` changed outside the app and was reloaded. Every setting can
    // differ, those baked into the open cards included, or none
    | { type: 'settings-reloaded' }
    // Week columns, weekly periods and "this week" / "last week" follow it
    | { type: 'week-start-changed' }
    | { type: 'confetti-setting-changed' }
    | { type: 'high-contrast-changed' }
    // Capture targets and "Capture into": capture only, no view shows them
    | { type: 'capture-targets-changed' }
    // Bookkeeping for the Starter Kit broken-links notice: no view shows it
    | { type: 'starter-kit-broken-links-changed' }
    | { type: 'full' } // Generic change requiring full refresh
