/**
 * Hours between two labels of a clock axis. Each divides a day, so the labels
 * fall on the same hours every day, midnight included.
 */
const HOUR_LABEL_STEPS = [1, 2, 3, 4, 6, 8, 12, 24]

/** Height one label needs: Chart.js's default 12px text at line height 1.2, plus its 3px gap */
const HOUR_LABEL_HEIGHT = 18

/**
 * The hours of a clock axis that get a label: every hour when they fit, else
 * the smallest step that does.
 *
 * Left alone, Chart.js keeps every n-th tick counted from one end of the axis:
 * 21:00, 23:00, 01:00 with no midnight, and other hours once the axis is
 * reversed.
 */
export function hourTicksThatFit<Tick extends { value: number }>(
    ticks: Tick[],
    axisHeight: number
): Tick[] {
    const room = Math.floor(axisHeight / HOUR_LABEL_HEIGHT) + 1
    if (ticks.length <= room) return ticks

    const every = (step: number): Tick[] => ticks.filter((tick) => tick.value % step === 0)
    const step = HOUR_LABEL_STEPS.find((hours) => every(hours).length <= room) ?? 24
    return every(step)
}
