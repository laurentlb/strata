# The history file

Strata's output is one JSON document: the complete history of a generated
world. Everything else (the Atlas, biographies, stories) is derived from it,
and it is what a game would ship. This page documents format **version 8**
(`schemaVersion`). The TypeScript definitions in
[src/core/types.ts](../src/core/types.ts) are the reference.

## Generating one

```
npm run sim -- --seed 42 --years 300 --settlements 60 --households 180 --out my-world
# → my-world/history.json (plus stats.json, report.md, stories.md)
```

- Same seed + same options + same content ⇒ the same file, byte for byte.
- `--set "section.key=value,…"` overrides any tunable (see below).
- `--setting PATH` uses your own content folder instead of `content/medieval`.

## Conventions

- **Ids** are integers, equal to the index in their array (`figures[17].id === 17`).
- **Time** is in months since the start: `tick`. Year = `meta.config.startYear + floor(tick / 12)`.
  Figures born before the start have negative `birthTick`.
- **Money** is in silver marks (integers).
- Lists "by decade" have one value per 10 years, starting at tick 0.
- **Hidden truths** are stored alongside the public record (a secret murder's
  real killer, a child's real father, which legend versions are invented).
  It is up to the reader (a game, the Atlas) to reveal them or not.

## Top level

| Key | Content |
|---|---|
| `schemaVersion` | format version (10) |
| `meta` | generator name and version, the `config` used (seed, years, start year, settlements, households, overrides), `ticksPerYear` (12), `endTick` |
| `terrain` | `width`, `height` (cells), `cellSize` (map units per cell), `elevation[]` (0–1000), `biome[]` (0 water, 1 plains, 2 forest, 3 hills, 4 mountains), `river[]` (0/1), row-major |
| `cultures[]` | `id`, `name`, `adjective`, `law` (`agnatic`, `male_preference`, `elective`) |
| `settlements[]` | see below |
| `routes[]` | `id`, `a`, `b` (settlement ids), `cost`, `sea` |
| `houses[]` | families |
| `titles[]` | lordships and kingdoms |
| `sites[]` | chapels, abbeys, convents, castles, battlefields |
| `legends[]` | tales and their versions |
| `artifacts[]` | objects with their owners |
| `figures[]` | people |
| `events[]` | everything that happened, in time order |

## Entities

**Settlement** — `id`, `name`, `x`, `y` (map units), `cell`, `foundedTick`,
`capacity` (people the land can feed), `populationByDecade[]`, `resources[]`
(`grain`, `timber`, `wool`, `stone`, `iron`, `silver`, `fish`, `salt`),
`trade` (trade value), `prosperityByDecade[]` (income produced),
`cultureByDecade[]` (culture id).

**House** — `id`, `name`, `founderId`, `foundedTick`, `origin` (`founder`,
`upstart`, `commoner`, `cadet`), `parentHouseId` (cadet branches),
`heads[]` (`figureId`, `fromTick`), `occupation` (`landed`, `knight`,
`merchant`, `craftsman`, `steward`, `yeoman`, `peasant`), `wealthByDecade[]`.

**Title** — `id`, `name`, `kind` (`lordship` — one per settlement, same id as
its settlement — or `realm`), `seat` (settlement), `holders[]` (`figureId`,
`fromTick`, `how`: `founding`, `inheritance`, `daughter`, `female_line`,
`grant`, `election`, `usurpation`, `conquest`, `rebellion`, `independence`,
`confiscation`, `purchase`), `lieges[]` (lordships: `realmId`, `fromTick`),
`law` (realms), `foundedTick`.

**Figure** — `id`, `givenName`, `houseId` (birth house), `sex` (`M`/`F`),
`origin` (`founder`, `born`, `commoner`, `upstart`), `birthTick`, `fatherId`,
`motherId`, `birthSettlementId`, `culture`, `traits` (`ambition`,
`vengefulness`, `greed`, `boldness`, `piety`, `honesty`: −100…100),
`biologicalFatherId` (hidden: set only when it differs from `fatherId`),
`burialSiteId`, `epithet` ("the Bold", "II", "the Younger"…), `office`
("Abbess of …"), `deathTick`, `deathCause` (`childhood_illness`, `illness`,
`accident`, `old_age`, `childbirth`, `famine`, `plague`, `murdered`, `slain`,
`executed`, `battle`, `grief`), `fadeTick` and `fadeReason` (left the record:
`church`, `emigrated`, `service`, `obscurity`, `married_away`, `household`,
`exiled`), `spouseIds[]`, `childIds[]`.

**Site** — `id`, `kind`, `name`, `settlementId`, `foundedTick`, `founderId`,
`houseId` (family chapels), `ruinedTick`, `burials[]` (`figureId`, `tick`).

**Artifact** — `id`, `kind` (`crown`, `seal`, `sword`, `ring`, `brooch`,
`chalice`, `reliquary`, `tapestry`, `book`, `helm`), `name`, `material`,
`description`, `makerId`, `makerName`, `madeTick`, `madeAt`, `value`,
`owners[]` (`tick`, `figureId` or `siteId`, `how`: `made`, `inherited`,
`regalia`, `dowry`, `gift`, `looted`, `stolen`, `sold`, `donated`, `seized`,
`eventId`), `fate` (`held` by a figure, `buried` in a site with a figure,
`treasury` of a site, `lost` at a place, `hoard` hidden near a place,
`unknown`). Ready-made loot: each item has a maker, a value, a chain of
owners and a resting place.

**Legend** — `id`, `kind` (`hero`, `ghost`, `saint`, `haunted_field`,
`curse`, `cursed`), `subjectKind` (`figure`, `event`, `artifact`),
`subjectId`, `place`, `originEventIds[]`, `versions[]` (`tick`, `text`,
`truth`: `true`, `exaggerated`, `distorted`, `invented`), `scapegoatId`.

## Villages, secrets and goals

- `villages[]`: `id`, `name`, `parentId` (town), `x`, `y`, `cell`,
  `quality` (0-100 land), `capacity`, `foundedTick`, `founderId`,
  `namedFor`, `abandonedTick` (null while inhabited), `abandonedCause`
  (plague, famine, war, drift, poor soil, enclosure), `resettledTicks`,
  `populationByDecade` (null before founding, 0 while deserted).
- `secrets[]`: `kind` (murder, affair, parentage, theft), `culprit`,
  `victim`, `accomplice`, `eventId` (the hidden act), `known` (who, when,
  how), `rumours` (who believed someone else did it: `holder`, `blamed`,
  `from`), `revealedTick`, `revealedBy`, `blackmail`.
- `goals[]`: `holder`, `kind` (avenge, score, seize, conspire, extort,
  silence, longing), `target`, `victim`, `titleId`, `since`, `until`,
  `outcome`, `causeEventId`, `mistaken` (rests on a false belief), `secret`.

## Events

Every event: `id`, `tick`, `type`, `place` (settlement or null),
`participants[]` (`kind`: `figure`, `house`, `settlement`; `id`; `role`),
`causes[]` (ids of earlier events), and optional `data`.

| Type | Participant roles | Data |
|---|---|---|
| `birth` | child, mother, father | `hiddenFather` (hidden truth) |
| `death` | deceased | `cause`, `age`, `killer`, `by`, `battle`, `apparent` (official cause of a secret murder) |
| `marriage` | husband, wife | `love`, `arranged`, `alliance`, `eloped`, `money`, `reconciliation`, `dowry` |
| `fade` | subject | `reason` |
| `famine` | settlement: stricken | `population`, `crowdingPct` |
| `plague` | settlements: stricken | |
| `migration` | house, leader, follower, settlement: from | |
| `rise` | house, founder | `kind` (merchant, knighted, yeoman, craftsman, steward) |
| `cadet` | founder, house, parent (house) | |
| `succession` | house, heir, predecessor | `age`, `relation` |
| `extinction` | house, last | |
| `title` | holder, predecessor | `title`, `titleId`, `how` |
| `usurpation` | usurper, rightful_heir, predecessor | `title`, `titleId` |
| `regency` | regent, ward | `title`, `years` |
| `rivalry` | instigator, rival | `over` |
| `duel` | winner, loser | `fatal` |
| `plot` | plotter, target | `title` |
| `murder` | murderer, victim | `motive`, `secret`, `method` |
| `accusation` | accuser, accused, victim | `true` |
| `vengeance` | avenger, target, avenged | `outcome` (killed, failed, attacker_died), `method`, `secret` |
| `feud` | two houses | |
| `reconciliation` | two houses, groom, bride, peacemaker | |
| `execution` | condemned, judge | |
| `friendship` | two friends | |
| `affair` | wife, lover, husband | `secret`, `withFriend`, `rekindled` |
| `betrayal` | betrayed, lover, wife | `friend` |
| `love` | lover, beloved | `forbidden` (feud, rank) |
| `elopement` | groom, bride | `against` |
| `heartbreak` | heartbroken, beloved | `why` |
| `vows` | subject | `office`, `siteId` |
| `alliance` | two kings, groom, bride | `realms` |
| `war` | aggressor, defender | `attacker`, `defender`, `motive` |
| `battle` | attacker/defender or rebel/loyalist | `name`, `victor`, `siteId`, `rebellion` |
| `conquest` | conqueror, former_lord | `title`, `from`, `to`, `fate` |
| `peace` | parties | `attacker`, `defender`, `battles`, `conquests` |
| `rebellion` | leader, rebel, king | `realm`, `lordships`, `of` |
| `deposition` | deposed, new_king | `realm`, `fate`, `conquest` |
| `independence` | new_king, former_king | `realm`, `from`, `realmId`, `lordships` |
| `submission` | leader, king | `realm` |
| `loan` | debtor, creditor, houses: borrower, lender | `amount` |
| `default` | debtor, creditor, houses | `amount` |
| `sale` | buyer, seller | `title`, `titleId`, `how` (sold, seized for debt) |
| `ruin` | house, head (or a site: `siteId`, `name`, `how`) | `debt` |
| `ennoblement` | house, head | `how` (land, knighthood) |
| `foundation` | founder | `siteId`, `kind`, `name` |
| `artifact` | owner, maker, taker, fallen, thief, seller, buyer, donor | `artifactId`, `name`, `kind`, `action`, `occasion`, `price`, `secret`… |
| `legend` | subject or scapegoat | `legendId`, `kind`, `artifactId` |
| `discovery` | knower, culprit, victim | `kind` (murder, affair, theft, parentage), `how` (witness, gossip), `secret` |
| `blackmail` | blackmailer, victim | `kind`, `secret` |
| `revelation` | revealer, culprit, victim, accomplice | `kind` |
| `confession` | penitent, culprit, victim, accomplice | `kind` |
| `challenge` | claimant, challenged | `title`, `outcome` (set aside, failed) |
| `conspiracy` | leader, target, conspirator…, informer | `stage` (formed is secret; exposed) |
| `coup` | leader, target, conspirator… | `occasion`, `outcome` (killed, failed), `conspirators` |
| `village` | town (settlement), founder or lord | `action` (founded, burned, abandoned, resettled), `villageId`, `name`, `cause`, `settlers`, `namedFor` |

A `discovery` with `false: 1` is a rumour: the `knower` came to believe that
`blamed` did it, from the `teller`.

## Customizing a world

All tunables and names live in a content folder (default
[content/medieval/](../content/medieval)): `cultures.json` (peoples: names,
house and place names, laws, trait leanings, trade), `names.json` (saints),
`demography.json`, `houses.json`, `drama.json`, `social.json`, `love.json`,
`women.json`, `politics.json`, `economy.json`, `artifacts.json`,
`legends.json`. Copy the folder, edit it, and run with
`--setting path/to/your-folder`. Single values can also be overridden on the
command line: `--set "drama.warPpmPerYear=10000,economy.dowryPct=20"`.

## Versioning

`schemaVersion` changes whenever a field is removed, renamed or changes
meaning; adding fields or event types also bumps it during the prototype
phase. Readers should ignore unknown fields and event types. History:
v5 legends, v6 love/women/politics/epithets, v7 economy/artifacts,
v8 cultures, v9 intrigue (secrets, blackmail, confessions, conspiracies),
v10 villages, secrets with knowledge, goals.
