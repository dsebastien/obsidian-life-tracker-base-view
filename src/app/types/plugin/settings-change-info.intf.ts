/**
 * Describes what changed in settings to enable targeted updates
 */
export type SettingsChangeInfo =
    | { type: 'preset-updated'; presetId: string }
    | { type: 'preset-added'; presetId: string }
    | { type: 'preset-deleted'; presetId: string }
    | { type: 'animation-duration-changed' }
    | { type: 'property-definitions-changed' }
    | { type: 'confetti-setting-changed' }
    | { type: 'high-contrast-changed' }
    // Capture targets and "Capture into": capture only, no view shows them
    | { type: 'capture-targets-changed' }
    // `data.json` changed outside the app and was reloaded. Every setting can
    // differ, those baked into the open cards included
    | { type: 'settings-reloaded' }
    // Any other change: views refresh their data, open cards keep their config
    | { type: 'full' }
