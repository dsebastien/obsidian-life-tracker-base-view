import type {
    Mapping,
    PropertyDefinition,
    StarterKitNoteType,
    StarterKitProperty,
    StarterKitPropertyLink
} from '../types'
import { createDefaultPropertyDefinition, PROPERTY_TYPES } from '../types'
import type { ObsidianPropertyType } from '../types'

/**
 * Starter Kit supports property types Life Tracker does not (`select`, `url`,
 * `time`, plus the legacy `multitext` / `boolean` aliases it normalizes away).
 * All of them are string-typed on disk, so they map onto `text` rather than
 * being stored verbatim — an unknown type would leave the settings dropdown
 * blank and fall back to a generic editor anyway.
 */
export function normalizeStarterKitType(type: string): ObsidianPropertyType {
    if ((PROPERTY_TYPES as string[]).includes(type)) {
        return type as ObsidianPropertyType
    }
    if (type === 'multitext') return 'list'
    if (type === 'boolean') return 'checkbox'
    return 'text'
}

/**
 * A Starter Kit property together with where it came from.
 */
export interface StarterKitSource {
    property: StarterKitProperty
    /** Owning note type, or null for a Starter Kit global property */
    noteType: StarterKitNoteType | null
}

/**
 * Build the link stored on a definition for a given source.
 */
export function buildLink(source: StarterKitSource): StarterKitPropertyLink {
    const link: StarterKitPropertyLink = {
        noteTypeId: source.noteType?.id ?? null,
        noteTypeName: source.noteType?.name ?? '',
        propertyName: source.property.name
    }
    // Only recorded when Starter Kit actually supplies one, so the field's
    // absence keeps meaning "fall back to the name"
    if (source.property.id) {
        link.propertyId = source.property.id
    }
    return link
}

/**
 * Whether a link points at the given source.
 *
 * Prefers Starter Kit's stable property id, which survives a rename — matching
 * on the name alone would orphan a link the moment the user renamed the property
 * there. The name stays as the fallback for links made before Starter Kit had
 * ids, and for a Starter Kit old enough not to expose them.
 *
 * The note type must always agree: the same property name (or a recycled id)
 * under a different note type is a different property.
 */
export function linkMatches(
    link: StarterKitPropertyLink | null | undefined,
    source: StarterKitSource
): boolean {
    if (!link) return false
    if (link.noteTypeId !== (source.noteType?.id ?? null)) return false

    if (link.propertyId && source.property.id) {
        return link.propertyId === source.property.id
    }
    return link.propertyName === source.property.name
}

/**
 * Why a stored link resolves to nothing (issue #190).
 *
 * - `note-type-missing`: no note type with the stored id, and none with the
 *   stored name.
 * - `note-type-ambiguous`: no note type with the stored id, and several with
 *   the stored name. Never guessed.
 * - `property-missing`: the note type was found (by id, or by name) but has no
 *   such property; for a global link, no such global property.
 * - `source-already-linked`: found by name, but that property is already
 *   linked by id to another definition, or claimed by an earlier name match.
 */
export type BrokenLinkReason =
    'note-type-missing' | 'note-type-ambiguous' | 'property-missing' | 'source-already-linked'

/**
 * How a stored link resolves against the current Starter Kit.
 *
 * - `id`: the note type id exists (or the link is global); matched as
 *   `linkMatches` always did.
 * - `name`: the note type id does not exist here; the note type was found by
 *   its stored name instead. Typical of a vault whose note types were created
 *   separately from the definitions (other ids, same names).
 * - `broken`: nothing matches, with the reason.
 */
export type LinkResolution =
    | { kind: 'id'; source: StarterKitSource }
    | { kind: 'name'; source: StarterKitSource }
    | { kind: 'broken'; reason: BrokenLinkReason }

/** The part of a Starter Kit note type that link resolution needs */
export type NoteTypeRef = Pick<StarterKitNoteType, 'id' | 'name'>

/**
 * Note types that have at least one source. Callers should pass Starter Kit's
 * full list instead: a note type without properties yields no source.
 */
export function noteTypesOf(sources: readonly StarterKitSource[]): NoteTypeRef[] {
    const byId = new Map<string, NoteTypeRef>()
    for (const source of sources) {
        if (source.noteType && !byId.has(source.noteType.id)) {
            byId.set(source.noteType.id, { id: source.noteType.id, name: source.noteType.name })
        }
    }
    return [...byId.values()]
}

function sameNoteTypeName(a: string, b: string): boolean {
    return a.trim().toLowerCase() === b.trim().toLowerCase()
}

/**
 * Resolve one stored link: by id first, then, only when the stored note type
 * id does not exist at all, by the stored note type name (issue #190).
 *
 * The guards of `linkMatches` hold: a property is only ever looked up inside
 * one note type, so a same-named property under another type never matches.
 * An id that exists is final, even if that type lost the property and another
 * type carries the stored name: an existing id is never overridden by a name.
 * Global links (no note type) have no name fallback.
 *
 * `noteTypes` should list every Starter Kit note type, including those without
 * properties: they still own their id, and still count for the name. Defaults
 * to the note types found in `sources`.
 *
 * Ownership is not checked here (one link at a time): use `resolveLinks`.
 */
export function resolveLink(
    link: StarterKitPropertyLink,
    sources: readonly StarterKitSource[],
    noteTypes: readonly NoteTypeRef[] = noteTypesOf(sources)
): LinkResolution {
    const idExists =
        link.noteTypeId === null || noteTypes.some((noteType) => noteType.id === link.noteTypeId)
    if (idExists) {
        const source = sources.find((candidate) => linkMatches(link, candidate))
        return source ? { kind: 'id', source } : { kind: 'broken', reason: 'property-missing' }
    }

    if (link.noteTypeName.trim().length === 0) {
        return { kind: 'broken', reason: 'note-type-missing' }
    }

    const named = noteTypes.filter((noteType) => sameNoteTypeName(noteType.name, link.noteTypeName))
    const [match] = named
    if (!match) return { kind: 'broken', reason: 'note-type-missing' }
    if (named.length > 1) return { kind: 'broken', reason: 'note-type-ambiguous' }

    const inType = sources.filter((source) => source.noteType?.id === match.id)
    // Property id first (it survives a rename), then the name
    const source =
        (link.propertyId
            ? inType.find((candidate) => candidate.property.id === link.propertyId)
            : undefined) ??
        inType.find((candidate) => candidate.property.name === link.propertyName)

    return source ? { kind: 'name', source } : { kind: 'broken', reason: 'property-missing' }
}

/**
 * Resolve every linked definition, keyed by definition id.
 *
 * A source belongs to at most one definition: links matched by id claim theirs
 * first (whatever the order), then name matches in definition order. A name
 * match on a source already claimed is `source-already-linked`: using it
 * would give two definitions one link, and the rewrite would hand one the
 * other's exact link.
 */
export function resolveLinks(
    definitions: readonly PropertyDefinition[],
    sources: readonly StarterKitSource[],
    noteTypes: readonly NoteTypeRef[] = noteTypesOf(sources)
): Map<string, LinkResolution> {
    const resolutions = new Map<string, LinkResolution>()
    for (const definition of definitions) {
        if (!definition.starterKitLink) continue
        resolutions.set(definition.id, resolveLink(definition.starterKitLink, sources, noteTypes))
    }

    const claimed = new Set<StarterKitSource>()
    for (const resolution of resolutions.values()) {
        if (resolution.kind === 'id') claimed.add(resolution.source)
    }
    for (const [id, resolution] of resolutions) {
        if (resolution.kind !== 'name') continue
        if (claimed.has(resolution.source)) {
            resolutions.set(id, { kind: 'broken', reason: 'source-already-linked' })
        } else {
            claimed.add(resolution.source)
        }
    }
    return resolutions
}

/** Plain-language reason a link is broken, for settings and notices */
export function describeBrokenLink(link: StarterKitPropertyLink, reason: BrokenLinkReason): string {
    switch (reason) {
        case 'note-type-missing':
            return `no note type "${link.noteTypeName}" in Starter Kit`
        case 'note-type-ambiguous':
            return `several note types are named "${link.noteTypeName}"`
        case 'property-missing':
            return link.noteTypeId === null
                ? `no global property "${link.propertyName}" in Starter Kit`
                : `no property "${link.propertyName}" in note type "${link.noteTypeName}"`
        case 'source-already-linked':
            return `"${link.propertyName}" in "${link.noteTypeName}" is already linked to another definition`
    }
}

/** A linked definition whose Starter Kit source was found by name */
export interface NameMatchedLink {
    definition: PropertyDefinition
    source: StarterKitSource
}

/** A linked definition whose link resolves to nothing, with the reason */
export interface BrokenLink {
    definition: PropertyDefinition
    reason: BrokenLinkReason
}

/** Linked definitions whose source was found by note type name, not id */
export function findNameMatchedLinks(
    definitions: readonly PropertyDefinition[],
    sources: readonly StarterKitSource[],
    noteTypes: readonly NoteTypeRef[] = noteTypesOf(sources)
): NameMatchedLink[] {
    const resolutions = resolveLinks(definitions, sources, noteTypes)
    const matches: NameMatchedLink[] = []
    for (const definition of definitions) {
        const resolution = resolutions.get(definition.id)
        if (resolution?.kind === 'name') matches.push({ definition, source: resolution.source })
    }
    return matches
}

/** Linked definitions whose link resolves to nothing, each with the reason */
export function findBrokenLinks(
    definitions: readonly PropertyDefinition[],
    sources: readonly StarterKitSource[],
    noteTypes: readonly NoteTypeRef[] = noteTypesOf(sources)
): BrokenLink[] {
    const resolutions = resolveLinks(definitions, sources, noteTypes)
    const broken: BrokenLink[] = []
    for (const definition of definitions) {
        const resolution = resolutions.get(definition.id)
        if (resolution?.kind === 'broken') broken.push({ definition, reason: resolution.reason })
    }
    return broken
}

/**
 * A short, order-independent key for a set of broken links (definition ids and
 * reasons), so the startup notice only speaks when the set changed.
 * Empty when nothing is broken.
 */
export function brokenLinksFingerprint(broken: readonly BrokenLink[]): string {
    return broken
        .map((entry) => `${entry.definition.id}:${entry.reason}`)
        .sort()
        .join('|')
}

/**
 * Rewrite the stored ids (and note type name) of every name-matched link to
 * the ones of this vault, so later loads match by id. Only the link changes.
 *
 * Returns null when no link was matched by name.
 */
export function rewriteNameMatchedLinks(
    definitions: readonly PropertyDefinition[],
    sources: readonly StarterKitSource[],
    noteTypes: readonly NoteTypeRef[] = noteTypesOf(sources)
): PropertyDefinition[] | null {
    const matches = new Map(
        findNameMatchedLinks(definitions, sources, noteTypes).map((match) => [
            match.definition.id,
            match.source
        ])
    )
    if (matches.size === 0) return null

    return definitions.map((definition) => {
        const source = matches.get(definition.id)
        return source ? { ...definition, starterKitLink: buildLink(source) } : definition
    })
}

/**
 * Whether a source can be imported at all.
 *
 * A note type whose mappings are all disabled recognizes **no** notes in Starter
 * Kit. Life Tracker reads an empty mapping list as "applies to every note"
 * (`propertyApplies` returns true when nothing is enabled), so importing such a
 * property would silently invert its scope from *nothing* to *everything* — and
 * a property that applies everywhere gets written into unrelated notes. There is
 * no way to express "matches nothing" in a Life Tracker definition, so these are
 * refused rather than mis-scoped.
 */
export function isImportableSource(source: StarterKitSource): boolean {
    if (source.property.name.trim().length === 0) return false
    if (!source.noteType) return true
    return source.noteType.mappings.some((mapping) => mapping.enabled)
}

/**
 * Mappings a linked definition should carry.
 *
 * Copied from the owning note type so the property applies to that type's notes.
 * This is a *data copy*, not a reimplementation of Starter Kit's recognition:
 * Life Tracker asks "does this property apply to this note?", which is a plain
 * OR over the mappings, not "which single type is this note?" — the question
 * whose tag-priority rules live in Starter Kit and must stay there.
 *
 * Global properties get none, matching their "applies everywhere" semantics.
 */
function mappingsFor(source: StarterKitSource): Mapping[] {
    if (!source.noteType) return []
    return source.noteType.mappings.map((mapping) => ({ ...mapping }))
}

/**
 * The label to keep for a linked property.
 *
 * `displayName` is *presentation*, which Life Tracker owns — Starter Kit
 * defaults it to the raw property name, so letting it win would turn a
 * carefully labelled "Energy Level" back into "health_energy_level" on every
 * card and in the capture dialog. A label the user actually customized (one that
 * differs from the raw name) is therefore kept; otherwise Starter Kit's is taken,
 * which is how a freshly imported property gets a sensible label.
 */
function resolveDisplayName(definition: PropertyDefinition, property: StarterKitProperty): string {
    const current = definition.displayName.trim()
    const customized = current.length > 0 && current !== definition.name
    return customized ? definition.displayName : property.displayName
}

/**
 * Fields Starter Kit owns on a linked definition (issue: SK integration).
 *
 * Everything else — `id`, `order`, `displayName`, `valueMapping`, `polarity`,
 * `valueEmojis`, `showInQuickAdd`, `starterKitLink` — belongs to Life Tracker
 * and must survive every sync.
 */
export function applyStarterKitStructure(
    definition: PropertyDefinition,
    source: StarterKitSource
): PropertyDefinition {
    const { property } = source

    return {
        ...definition,
        name: property.name,
        displayName: resolveDisplayName(definition, property),
        type: normalizeStarterKitType(property.type),
        allowedValues: Array.isArray(property.allowedValues)
            ? property.allowedValues.slice()
            : property.allowedValues,
        numberRange: property.numberRange ? { ...property.numberRange } : null,
        defaultValue: Array.isArray(property.defaultValue)
            ? [...property.defaultValue]
            : property.defaultValue,
        required: property.required,
        description: property.description,
        mappings: mappingsFor(source),
        starterKitLink: buildLink(source)
    }
}

/**
 * Whether a definition's structure already matches its Starter Kit source, so a
 * sync would be a no-op. Lets the loader skip writing settings on every start.
 */
export function isStructureInSync(
    definition: PropertyDefinition,
    source: StarterKitSource
): boolean {
    const synced = applyStarterKitStructure(definition, source)
    return JSON.stringify(synced) === JSON.stringify(definition)
}

/**
 * Create a brand-new Life Tracker definition from a Starter Kit property.
 */
export function createLinkedDefinition(
    source: StarterKitSource,
    id: string,
    order: number
): PropertyDefinition {
    return applyStarterKitStructure(createDefaultPropertyDefinition(id, order), source)
}

/**
 * Flatten Starter Kit's note types and global properties into one list of
 * importable sources, note types first, in Starter Kit's own order.
 */
export function collectSources(
    noteTypes: StarterKitNoteType[],
    globalProperties: StarterKitProperty[]
): StarterKitSource[] {
    const sources: StarterKitSource[] = []

    for (const noteType of noteTypes) {
        for (const property of noteType.properties) {
            sources.push({ property, noteType })
        }
    }
    for (const property of globalProperties) {
        sources.push({ property, noteType: null })
    }

    return sources
}

/**
 * What importing a source would do to the current definitions.
 *
 * - `create`: no definition uses that property name yet.
 * - `relink`: a definition is already linked to this exact source; importing
 *   refreshes its structure.
 * - `adopt`: an *unlinked* definition already uses that property name. Importing
 *   links it and takes structure from Starter Kit — the user's polarity, emojis
 *   and value mapping are kept, so this is safe but is surfaced separately
 *   because it changes where the structure comes from.
 * - `conflict`: the name is taken by a definition linked to a *different*
 *   source, or by an earlier entry in this same plan. Never resolved silently.
 * - `unmatched`: the source cannot be represented — a blank property name, or a
 *   note type with no enabled mappings (see `isImportableSource`).
 */
export type ImportAction = 'create' | 'relink' | 'adopt' | 'conflict' | 'unmatched'

export interface ImportPlanEntry {
    source: StarterKitSource
    action: ImportAction
    /** Existing definition this entry would touch, when there is one */
    existingId: string | null
}

/**
 * Decide what would happen for each source, without changing anything.
 *
 * Property *name* is the identity: two definitions for the same frontmatter key
 * would both write to it, so the name is what can collide.
 */
export function planImport(
    sources: StarterKitSource[],
    definitions: PropertyDefinition[],
    noteTypes: readonly NoteTypeRef[] = noteTypesOf(sources)
): ImportPlanEntry[] {
    // Which definition each source already owns through its link (by id, or by
    // note type name when the stored id does not exist here). Resolved up
    // front because a linked definition is *not* competing for a name — it is
    // the one whose name is about to change.
    const resolvedSources = new Map<string, StarterKitSource>()
    for (const [id, resolution] of resolveLinks(definitions, sources, noteTypes)) {
        if (resolution.kind !== 'broken') resolvedSources.set(id, resolution.source)
    }
    const linkedFor = new Map<StarterKitSource, PropertyDefinition>()
    const linkedDefinitionIds = new Set<string>()
    for (const source of sources) {
        const linked = definitions.find(
            (definition) => resolvedSources.get(definition.id) === source
        )
        if (linked && !linkedDefinitionIds.has(linked.id)) {
            linkedFor.set(source, linked)
            linkedDefinitionIds.add(linked.id)
        }
    }

    // Names currently in use, excluding definitions a source will rename: after
    // `mood` → `feeling`, a *new* Starter Kit `mood` must not be reported as
    // colliding with the definition that is itself moving off that name.
    const byName = new Map<string, PropertyDefinition>()
    for (const definition of definitions) {
        if (definition.name && !linkedDefinitionIds.has(definition.id)) {
            byName.set(definition.name, definition)
        }
    }

    // Names that link-resolved sources will take. Reserved up front so a source
    // that merely happens to share a name cannot claim it first purely by being
    // earlier in the list — the definition that already belongs to a source has
    // the better claim on its own name.
    const reservedNames = new Set<string>()
    for (const source of linkedFor.keys()) {
        reservedNames.add(source.property.name)
    }

    // Names claimed by earlier entries in this same plan. Only successful
    // entries claim: an entry that ends up a conflict changes nothing, so it
    // must not block a later source that legitimately wants the name.
    const claimedNames = new Set<string>()

    return sources.map((source): ImportPlanEntry => {
        const name = source.property.name

        if (!isImportableSource(source)) {
            return { source, action: 'unmatched', existingId: null }
        }

        const linked = linkedFor.get(source)
        if (linked) {
            // A rename must not land on a name another definition already uses:
            // two definitions writing one frontmatter key is the failure this
            // whole plan exists to prevent
            const blocker = byName.get(name)
            if ((blocker && blocker.id !== linked.id) || claimedNames.has(name)) {
                return { source, action: 'conflict', existingId: linked.id }
            }
            claimedNames.add(name)
            return { source, action: 'relink', existingId: linked.id }
        }

        if (claimedNames.has(name) || reservedNames.has(name)) {
            return { source, action: 'conflict', existingId: byName.get(name)?.id ?? null }
        }

        const existing = byName.get(name)
        if (!existing) {
            claimedNames.add(name)
            return { source, action: 'create', existingId: null }
        }
        if (!existing.starterKitLink) {
            claimedNames.add(name)
            return { source, action: 'adopt', existingId: existing.id }
        }
        return { source, action: 'conflict', existingId: existing.id }
    })
}

/**
 * Apply a plan to a definition list, returning a new list.
 *
 * Conflicts and unmatched sources are skipped: they need a human decision, and
 * silently rebinding a definition to a different note type's property would be
 * the most destructive thing this integration could do.
 */
export function applyImportPlan(
    definitions: PropertyDefinition[],
    plan: ImportPlanEntry[],
    generateId: () => string
): PropertyDefinition[] {
    const result = definitions.map((definition) => definition)
    const indexById = new Map(result.map((definition, index) => [definition.id, index]))
    // Past the highest existing order, not the list length: deletions leave gaps,
    // and reusing an order would sort the import in among existing properties
    let nextOrder = result.reduce((highest, d) => Math.max(highest, d.order), -1) + 1

    for (const entry of plan) {
        if (entry.action === 'conflict' || entry.action === 'unmatched') continue

        if (entry.action === 'create') {
            result.push(createLinkedDefinition(entry.source, generateId(), nextOrder))
            nextOrder++
            continue
        }

        const index = entry.existingId === null ? undefined : indexById.get(entry.existingId)
        const existing = index === undefined ? undefined : result[index]
        if (index === undefined || !existing) continue

        result[index] = applyStarterKitStructure(existing, entry.source)
    }

    return result
}

/**
 * Refresh every linked definition against Starter Kit, in place.
 *
 * Definitions whose source has disappeared are **kept as-is**: Starter Kit may
 * simply be mid-edit, and deleting a user's tracked property because a note type
 * was renamed would be indefensible. They keep working with their last-synced
 * structure; the settings UI flags them.
 *
 * Returns null when nothing changed, so callers can skip persisting.
 */
export function syncLinkedDefinitions(
    definitions: PropertyDefinition[],
    sources: StarterKitSource[],
    noteTypes: readonly NoteTypeRef[] = noteTypesOf(sources)
): PropertyDefinition[] | null {
    let changed = false
    const resolutions = resolveLinks(definitions, sources, noteTypes)

    const next = definitions.map((definition) => {
        const link = definition.starterKitLink
        if (!link) return definition

        const resolution = resolutions.get(definition.id)
        if (!resolution || resolution.kind === 'broken') return definition
        const { source } = resolution
        // A note type that lost its last enabled mapping would otherwise widen
        // this property's scope from "its notes" to "every note"
        if (!isImportableSource(source)) return definition

        // A rename in Starter Kit must not land on a name another definition
        // already holds — that would leave two definitions writing one
        // frontmatter key. Left alone and flagged instead.
        if (source.property.name !== definition.name) {
            const taken = definitions.some(
                (other) => other.id !== definition.id && other.name === source.property.name
            )
            if (taken) return definition
        }

        const synced = applyStarterKitStructure(definition, source)
        // A link found by name keeps its stored ids: rewriting them is the
        // user's call (`rewriteNameMatchedLinks`), offered once per load
        if (resolution.kind === 'name') synced.starterKitLink = link
        if (JSON.stringify(synced) === JSON.stringify(definition)) return definition

        changed = true
        return synced
    })

    return changed ? next : null
}
