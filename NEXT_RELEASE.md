### Your own texts in tooltips

If you map texts to numbers (for example `⭐⭐` to 2), the tooltip of a heatmap day now shows your text instead of the number. So does the tooltip of a point on a line, bar or area chart. (#193)

- You see the text only when the value is a single entry. Averages, sums, running totals and moving averages stay numbers.
- When several texts have the same number, the tooltip shows the first one in your list.
- If a property has both a value mapping and value emojis, the text replaces the emoji.

The idea and the first version come from an outside contributor. Thank you! (#194)

### Your own texts in the heatmap legend

With **Colors → Custom mapping…**, the legend of a heatmap now shows your texts next to the colors, instead of `1`, `2`, `3`. (#163)

- When several texts share a number, the legend lists them all, for example `weekend / vacation`.
- A value that is not in your mapping still counts as 0. If a day has that color for this reason, the legend shows the number too, for example `none / 0`.

This works for text properties. List properties are not supported yet.

### Open cards follow your settings

When you name or delete a property definition, or when a sync changes the plugin settings, the open cards now update too. Before, you had to reopen the base.
