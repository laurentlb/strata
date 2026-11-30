# How a world is generated

This document explains what Strata simulates, how, and at what depth. It is
meant for a reader who wants to understand where the stories come from.
Exact numbers live in the tunable files under [`content/medieval/`](../content/medieval);
the values quoted here are the current defaults.

- [The pipeline](#the-pipeline)
- [Ground rules: determinism and causality](#ground-rules-determinism-and-causality)
- [1. Geography](#1-geography)
- [1b. Peoples](#1b-peoples)
- [2. The passage of time](#2-the-passage-of-time)
- [3. The general population, famine and plague](#3-the-general-population-famine-and-plague)
- [4. Notable people: birth, marriage, death](#4-notable-people-birth-marriage-death)
- [5. Who is in the record](#5-who-is-in-the-record)
- [6. Houses and succession](#6-houses-and-succession)
- [7. Lordships and kingdoms](#7-lordships-and-kingdoms)
- [8. Personality](#8-personality)
- [9. Conflict: rivalries, murders, grudges, feuds](#9-conflict-rivalries-murders-grudges-feuds)
- [10. War](#10-war)
- [11. Private lives: friendship, affairs, hidden parentage](#11-private-lives-friendship-affairs-hidden-parentage)
- [11b. Love](#11b-love)
- [11c. Women's power](#11c-womens-power)
- [11d. Politics](#11d-politics)
- [11e. Economy](#11e-economy)
- [11f. Artifacts](#11f-artifacts)
- [12. Places and burials](#12-places-and-burials)
- [13. Legends](#13-legends)
- [14. Truth versus record](#14-truth-versus-record)
- [15. After the simulation: stories, text, Atlas](#15-after-the-simulation-stories-text-atlas)
- [16. How it is tuned](#16-how-it-is-tuned)
- [What is not simulated (yet)](#what-is-not-simulated-yet)

## The pipeline

```
seed + config + content (tunables, names)
        │
        ▼
 SIMULATION (src/core) ── pure function, no I/O, deterministic
   terrain → settlements → routes → founding families → titles
   then, for every month: disasters, deaths, marriages, births,
   friendships & affairs, rivalries/plots/vengeance, war,
   (yearly) fading & rising families, sites, legends
        │
        ▼
 HISTORY (JSON) ── terrain, settlements, routes, houses, titles, sites,
                   legends, figures, events (each with causes)
        │
        ├── ANALYSIS (src/analysis): statistics, invariant checks, story sifting
        ├── NARRATION (src/narrate): kinship labels, biographies, story prose
        └── ATLAS (src/atlas + atlas/web): static website with chunked data
```

The simulation knows nothing about text or the web. Everything a reader sees
is derived afterwards from the history file, which is also what a game
developer would ship.

## Ground rules: determinism and causality

- **Same seed, same world.** A seeded PRNG (xoshiro128\*\*) replaces
  `Math.random()`, with one independent stream per subsystem (births,
  deaths, marriages, war…). Changing one system does not reshuffle the
  others, so experiments are comparable.
- **Integer arithmetic** for everything that affects the outcome
  (probabilities are in parts per million, traits are integers), so the core
  can be ported to C++/Rust and give identical results.
- **Every event records its causes.** A death in a famine points to the
  famine; a vengeance killing points to the accusation that motivated it,
  which points to the murder, which points to the rivalry. These links are
  what allows "why did this happen?" in the Atlas, and what the story sifter
  searches.

## 1. Geography

- **Terrain:** a 128×128 grid. Elevation is integer value noise (4 octaves)
  minus a radial falloff, giving a continent surrounded by sea. Percentiles
  set sea level (38% water), mountains and hills; a second noise field
  (moisture) splits lowland into plains and forest.
- **Rivers:** from random high points, follow the steepest descent to the
  sea.
- **Settlements:** every land cell gets a score (fertility within 3 cells,
  bonuses for rivers and coasts, some randomness). The best cells are taken
  greedily with a minimum spacing. Each settlement gets a **carrying
  capacity**: how many people its land can feed (plains and river land
  fertile, forest and hills less, mountains barely; +15% on the coast).
- **Routes:** travel cost along a straight line depends on terrain (rivers
  are easy, mountains hard, water means a sea route). A minimum spanning tree
  guarantees everything is connected, plus each settlement's two cheapest
  links.
- **Realms:** about one kingdom per 10 settlements. Capitals are chosen far
  apart (farthest-point sampling by route distance, starting with the
  richest settlement); every settlement joins the nearest capital.

## 1b. Peoples

A world holds two to four peoples, defined in
[content/medieval/cultures.json](../content/medieval/cultures.json):

| People | Flavour | Succession law | Leanings |
|---|---|---|---|
| Ardish | Anglo-Norman | agnatic (sons only) | a little ambitious |
| Velsk | Norse | male preference (daughters before cousins) | bold, vengeful, less pious |
| Caerwyn | Welsh | elective: the house chooses its ablest grown man | pious, vengeful, honest, generous |
| Monteval | Occitan | male preference | ambitious, greedy; +30% trade |

- **Regions:** culture seeds are placed far apart on the road network and
  every settlement joins the nearest, so peoples hold regions with mixed
  borders. Places, houses and people are named in their people's tongue.
- **People** take their father's culture (founders and commoners, that of
  the land); a culture's leanings shift its people's traits.
- **Laws:** a kingdom follows the law of its capital's people.
- **Frictions:** families prefer partners of their own people (x2); a lord of
  another people than his king is less loyal (−20); rebels of another people
  proclaim their own kingdom rather than take the crown; kings war more
  readily on other peoples (x1.3).
- **Change:** a town slowly takes on the culture of its lords (0.8% a year
  while they differ), so the cultural map shifts over centuries.

## 2. The passage of time

One tick is one month. Each month, in order: disasters, deaths, marriages,
births, friendships and affairs, conflict, war. Once a year: fading and
rising families, migration, new chapels and castles, legends. Dev worlds run
200 years (2,400 ticks), the showcase 300.

## 3. The general population, famine and plague

Ordinary people are not individuals: each settlement has a **background
population** that grows logistically toward its capacity (3%/year at
low density).

- **Famine:** the yearly chance is 6% at full capacity and scales with the
  square of crowding, so famines follow overpopulation. A famine lasts a
  year, kills 12% of the background population, and multiplies mortality of
  notable people there by 2.5.
- **Plague:** 1.5% chance per year. It starts somewhere and spreads along
  routes (70% per link), kills a quarter of the population it reaches, and
  adds heavy mortality to notables for 8 months.
- **Migration:** in a famine, families may leave for the least crowded
  neighboring settlement.

## 4. Notable people: birth, marriage, death

Notable people (nobles, gentry, risen families) are simulated one by one.

- **Death:** an age table of annual mortality (22% in the first year, under
  1% for older children, rising after 45, 22% at 80+), plus famine, plague,
  childbirth (1.2% per birth) and violence. Causes are recorded:
  childhood illness, illness, accident, old age, childbirth, famine, plague,
  murdered, slain, executed, battle.
- **Marriage:** single people look for a spouse each month (4%) among
  unmarried people of the other sex in nearby settlements, within 20 years of
  age, and not too closely related (no shared parent or grandparent). Women
  can marry from 15; men from 20, but **younger sons wait until 25** (eldest
  sons marry early, as heirs did). Widows and widowers mourn a year. 10% never
  marry (church, circumstance). If no suitable notable partner exists, a
  **commoner** may be brought in from the background population.
- **Birth:** married women from 15 to 45 conceive at 4.5% per month, with
  declining fertility after 35, a year's gap after each birth, and 4% of
  people sterile. Children belong to their father's house; names avoid
  living siblings' names.

Measured over 8 worlds: life expectancy at birth ~35, ~20% infant mortality,
~5.5 children per completed marriage, first marriage at ~17 (women) and ~21
(men).

## 5. Who is in the record

Following everyone's descendants would explode (early versions grew 2%/year).
Like a real chronicle, the record follows people who matter:

- **Anchored** people stay: house heads, heirs, their spouses, the head's
  mother, title holders, minors of anchored people, anyone involved in a
  dramatic event in the last 15 years, and anyone holding a grudge.
- Others may **fade** from age 18 (25%/year): they *leave the record* (entered
  the church, emigrated, took service, married away, fell into obscurity,
  fled into exile). Their biography ends with "after 1123 nothing more is
  recorded of him".
- A married younger son may instead found a **cadet branch** ("Peverel of
  Ashford").
- New families **rise** where a settlement has fewer notable households than
  its size warrants (a merchant, a knighted soldier, a steward…).

Result: the notable population levels off (CV ~5% once settled) while
families keep rising and dying out. About 17% of founding houses still exist
after 200 years, close to the historical rate of noble lines failing.

## 6. Houses and succession

A house has a sequence of heads. When a head dies, the successor is chosen by
**agnatic primogeniture**: the eldest son's line first (his sons if he is
dead), then younger sons, then up to the father's other lines. When nobody
qualifies, the house dies out (an `extinction` event).

## 7. Lordships and kingdoms

Each settlement is a **lordship**; each realm is a **kingdom** held by the
lord of its capital. Title succession:

1. the holder's heir in his house (as above);
2. otherwise the **female line**: a daughter's son, then a sister's son;
3. otherwise a **grant** by the king to a local house head (lordships) or an
   **election** of the strongest lord (kingdoms).

**Usurpation:** when the heir is weak (a minor, a female-line heir, or not a
son or grandson), an adult kinsman or a neighboring lord of the same realm
may seize the title. The chance grows with his ambition and boldness and
drops with his honesty. The rightful heir (and his mother) take a grudge
against the usurper.

## 8. Personality

Every figure has six traits, integers from −100 to +100: **ambition**,
**vengefulness**, **greed** (negative is generous), **boldness** (negative
is cautious), **piety**, **honesty**. Founders get random values; children
get half the average of their parents plus noise, so families have
temperaments ("the Vane are a vengeful lot") without being clones. Traits
drive almost every decision below.

## 9. Conflict: rivalries, murders, grudges, feuds

- **Rivalry:** ambitious, bold heads, heirs and lords may fall out with a
  man of another house in their own or a neighboring settlement, over land,
  precedence, an insult, a woman, a debt or hunting rights.
- **Duel:** rivals may fight (the bolder, the likelier). Prime age and
  boldness help; 35% of duels are fatal.
- **Murder plots:** ambitious, dishonest men plot against whoever stands
  between them and a title (the heir ahead of them, or an impatient heir
  against his own father), or against a rival. 55% succeed. **60% of
  murders are secret**: the official cause becomes "a sudden fever", "a fall
  from his horse", "a bad dish of eels"… A discovered plotter is executed by
  the king (60%) or flees into exile.
- **Accusations:** after a secret murder, the victim's kin may accuse
  someone months or years later. Only 40% of accusations name the true
  killer; otherwise suspicion falls on the victim's rival or a local man.
- **Grudges:** the victim's father, sons, brothers, widow, and sometimes his
  friends, take a grudge against the **believed** culprit. A widow passes her
  grudge to her son when he comes of age; a dying man's grudges may pass to
  his heir. Grudges last up to 40 years.
- **Vengeance:** men with grudges strike (likelier if vengeful and bold):
  45% kill the target, 20% die in the attempt, the rest fail and try again.
  If the target is already dead, a very vengeful avenger may turn on his son
  or house head.
- **Blood feud:** the second killing between two houses turns into a feud.
  Feuds end when the houses' heads (if not too vengeful) arrange a
  **reconciliation marriage**, or after 40 quiet years.

Measured: ~15% of adult men die violently; causal chains reach 10–20 linked
events and span up to a century.

## 10. War

Once a year, a king may declare war on a neighboring realm. The chance grows
with his ambition and boldness, ×4 if he holds a grudge against the other
king, ×3 to recover lost lands, more if the target is weak, and is spread
over all neighbors. During a war, battles happen at border lordships: up to 8
notable fighting men per side are levied from the area, the side with the
larger population (plus luck, plus a defender's advantage) wins, losers die
at 28%, winners at 8%. A won battle may lead to **conquest**: the lordship
changes realm, its castle may be slighted, and its lord submits or is
replaced by the conqueror's son (and takes a grudge). Wars end with peace
after 2–9 years or when the aggressor dies.

## 11. Private lives: friendship, affairs, hidden parentage

- **Friendship:** adults of the same settlement and similar age may become
  friends (likelier if honest and generous), at most two each. Friends may
  avenge each other.
- **Affairs:** a married woman may take a lover (likelier if impious and
  dishonest); in 35% of cases he is her husband's friend. Affairs last
  6–36 months and are secret.
- **Hidden parentage:** a child conceived during an affair is the lover's
  half of the time. The record names the husband; the truth is stored as the
  child's biological father. Some heirs are therefore not of their house's
  blood.
- **Discovery:** some affairs come to light: the husband takes a grudge (or a
  rivalry), and a friendship ends in betrayal.

## 11b. Love

- **Falling in love:** unmarried people aged 15 to 30, of the same or a
  nearby settlement and of similar age, may fall in love (bolder people more
  readily).
- **Love matches:** if nothing stands in the way, they marry for love.
  (Younger sons must still wait until 25.)
- **Forbidden love:** if their houses are at feud, or one comes from a
  titled house and the other from a commoner or newly risen family, the
  families forbid it. Bold lovers may **elope** and marry anyway; the
  bride's father may take a grudge against the groom.
- **Heartbreak:** if one marries another (an arranged match, typically for
  an heir of a titled house) or dies, the other is heartbroken; 12% then
  never marry.
- **Old loves:** years later, a married woman's affair is often with the
  love she lost, which can give a child of hidden parentage.
- **Grief:** 5% of survivors of a love match die within two years.

## 11c. Women's power

- **Succession laws:** each kingdom is either **agnatic** (only men
  inherit) or **male-preference** (a daughter inherits before brothers,
  nephews and cousins). Lordships follow their kingdom's law. A ruling lady
  or queen is succeeded by her sons, so titles move into her husband's
  house; her husband moves to her seat.
- **Regency:** when a minor inherits, his mother governs as regent until he
  is 16 and cuts the odds of usurpation (up to ~65% for a bold, ambitious
  regent).
- **Scheming mothers:** the ambitious, dishonest wife of a title holder may
  poison the heir who stands before her own son (usually secretly).
- **Poison:** a vengeful, bold widow may avenge her husband herself instead
  of waiting for a son to grow up.
- **Accusers and peacemakers:** a bold widow leads the accusation for her
  murdered husband; a forgiving wife or mother of a house head brokers peace
  marriages between feuding houses (and doubles their chances).
- **Vows:** pious unmarried women and widows found or join convents (pious
  men, abbeys); founders rule as abbess or abbot and are buried there.
- **Politics:** ruling ladies and regents take part in rivalries and plots
  (they do not duel).

## 11d. Politics

- **Loyalty** of each lord to his king: kinship (+), friendship (+), a grudge
  against the king (−60), ambition (−), honesty (+), distance from the
  capital (−), a greedy king (−), a king holding many lordships himself (−),
  a usurper or child on the throne (−), a claim of the lord's own (−).
- **Rebellion:** when lords are discontented, the most ambitious may lead
  them in rebellion. Rebel and loyal levies fight battles; after one to four
  years the stronger side (population × victories) wins:
  - the **king is deposed** (killed or exiled) and the leader takes the crown
    (always if he is the king's kinsman or has a claim);
  - or the rebels **proclaim a new kingdom** from their lordships;
  - or the rising is **crushed**: the leader is executed or exiled, rebel
    lordships confiscated and granted to the king's sons or loyal lords.
- **Royal alliances:** kings marry young members of their houses to each
  other; allied kingdoms do not fight while both kings live.
- **Claims:** a king whose mother or maternal grandfather held another
  crown may go to war to press his claim; taking an enemy's capital takes
  his crown, so one king can hold several.
- **Grants:** a king who holds more than two lordships besides his capital
  grants the extras to younger sons, kinsmen or loyal local lords.

## 11e. Economy

- **Resources** of each settlement come from the land within 5 cells: grain
  (plains), timber (forest), wool and stone (hills), iron and sometimes
  silver (mountains), fish and sometimes salt (coast).
- **Trade value**: roads meeting there (squared), towns within reach, a
  harbor, a river, and the value of its goods. Each year a settlement yields
  **rents** (4 marks per 100 inhabitants) and **trade** (proportional to
  population and to the square of trade value, so hubs concentrate wealth).
  Famine halves both.
- **Houses** live by an occupation:

  | Occupation | Income | Notes |
  |---|---|---|
  | landed | rents of its lordships (minus 10% royal tax) | keeps a retinue (35% of rents); kings receive the taxes |
  | merchant | 80% of the town's trade, shared among merchant houses | may be knighted, or buy land |
  | craftsman | 20% of trade, a wage, payment for commissions | makes the artifacts |
  | knight, steward | fees | |
  | yeoman, peasant | the land (halved in famine) | |

  Every house pays upkeep per member (more for nobles) and spends ~8% of
  its fortune each year (more if the head is generous, less if greedy).
- **Debt**: only landed houses borrow (from the richest merchant or lord
  nearby, 10% interest). After 8 years unpaid, a merchant creditor seizes
  a lordship, or the creditor takes a grudge. Others simply live poor.
- **Land market**: rich merchant houses buy lordships from ruined lords
  (not kings); the house becomes landed (an *ennoblement*).
- **Effects of wealth**: mortality x1.25 for the poor, x0.85 for the rich;
  a poor family's daughter finds half as many suitors; brides bring a dowry
  (10% of their family's fortune); families prefer partners of similar
  fortune, and "money marries blood" (a poor noble and a rich merchant's
  child); buildings cost money (castle 250, abbey 300, convent 80, chapel
  40); rich vassals are less loyal; a rebellion's strength counts the
  rebels' purses.

## 11f. Artifacts

Objects with histories, for the reader and as loot for games.

- **Made**: each realm's crown and seal; wedding gifts in rich houses; a
  sword to honour a victory; commissions by rich houses (books, chalices
  and reliquaries for the pious; tapestries, rings, brooches for merchants;
  swords, helms for lords); a reliquary or chalice for each new abbey or
  convent. A craftsman house of the area makes it and is paid. Swords get
  names ("Briarbite", "Ashtongue"); other objects are named for their owner,
  house, town or saint.
- **Passed on**: crowns and seals follow the realm (seized by usurpers,
  rebels and conquerors); rings and brooches go to daughters (so they move
  between houses); other objects go to the house heir, a child or the
  spouse.
- **Taken or lost**: on a battlefield death, an enemy loots the object
  (40%) or it is lost on the field (30%); rivals steal in secret; ruined
  houses sell to the rich.
- **Laid to rest**: personal objects may be buried with their owner (30%);
  the pious leave them to the local abbey; in famine or plague people hide
  treasures, and if the owner dies within three years the **hoard** is
  never found.
- **Cursed**: an object with four or more owners who died by violence (and
  most of its owners) becomes a cursed legend.
- **In the history file**: every artifact has its kind, name, material,
  maker, value, the full list of owners (with how each got it and the event)
  and its final fate (held, buried with someone in a site, in a treasury,
  lost on a battlefield, hidden in a hoard).

## 11g. Intrigue

(A longer explanation, for readers: [KNOWLEDGE.md](KNOWLEDGE.md).)

Code: [src/core/systems/intrigue.ts](../src/core/systems/intrigue.ts).

- **Secrets.** A secret murder, an affair, a theft or a child fathered by a
  lover creates a secret: kind, culprit, victim, accomplice, and who knows.
  A witness learns it 40% of the time. Each year knowers may let it slip to
  a friend or spouse (gossip).
- **Blackmail.** A greedy, dishonest knower may demand money: a tenth of
  the culprit's purse each year (at most 200 marks) — or the culprit has
  him killed, which is one more secret.
- **Revelation.** A knower with a grudge against the culprit, or an honest
  and pious one, may make it public. A revealed murder starts a grudge in
  the victim's kin; an affair, a grudge in the husband; a bastard heir, a
  **challenge**: the next in line may have him set aside.
- **Deathbed confessions.** Someone who dies in bed knowing a secret may
  confess (more likely for the culprit, and for the pious).
- **Knowledge.** Each secret records who knows it, since when, and how.
  Gossip may be twisted: the teller blames someone he hates, a rival, or a
  man of a house at feud with the victim's, and the hearer believes it
  (rumours spread on). Kin of a murdered man who learn the truth — or a lie
  — swear vengeance on the man they believe guilty. The dying may whisper a
  secret to a grown child.
- **Conspiracies.** An ambitious, dishonest man may plot against the lord
  he would succeed, a lord he hates, or a titled rival. He recruits up to
  two men a year among the target's enemies and his own friends; a loyal
  or honest candidate may inform instead (the informer is rewarded, the
  plotters punished), and each member is a risk of a leak. The coup comes
  at an occasion (a feast, a hunt, on the road): it kills the target and
  the leader takes the title, or fails and the plotters are punished.

## 11h. Villages

Code: [src/core/systems/villages.ts](../src/core/systems/villages.ts).

- **Founding.** When a town's background population passes 85% of what its
  land can feed, settlers (30-70) may leave to clear land 3-7 cells away.
  Seven times in ten a named man leads them (a younger son, a yeoman, a
  knight; never a lord), and the village often takes his name, by the
  naming customs of the town's people.
- **Life.** Villages grow toward what their land can feed and pay a quarter
  rent to the town's lord. Plague and famine in the town hit them too
  (harder on poor land); a battle at the town may burn them; thin soil has
  bad harvests; when land is freed in the town, people drift back; a greedy
  lord with wool to sell may clear a small village for sheep.
- **Desertion.** A village under 12 people, or an established one that falls
  below a tenth of its capacity after a blow, is deserted; the survivors
  return to the town. Ruins may be resettled after 20 years.

## 11i. Goals

Code: [src/core/systems/goals.ts](../src/core/systems/goals.ts). Each year
the simulation reads what people want from the state of the world —
grudges (to avenge a death, to settle a score), plots (to seize a title, to
join), blackmail (to extort, to silence), a lost love — and keeps a ledger:
when each goal began, when it ended, how (achieved, failed, exposed, the
target died first, the holder died first, a peace, given up), and whether
it rested on a false belief. Goals do not drive decisions themselves; they
record the motives the other systems act on, for the reader.

## Epithets

At the end, people with titles, house heads and legend subjects are given
what they came to be called, from public deeds only (a secret murder never
earns a name): *the Usurper, the Rebel, the Conqueror, the Avenger, the
Sword, the Regent, the Warlike, the Pious, the Stern, the Builder, the Bold
Lover, the Old, the Young*, or, for lords, their strongest trait (*the
Bold, the Fox, the Grasping, the Merciful*…). Kings who share a name get
regnal numbers (*Hamon Dyve II*); a son with his father's name becomes
*the Younger*.

## 12. Places and burials

- **Family chapels** are founded by pious house heads, **abbeys** by very
  pious lords, **castles** by lords at their seat (rebuilt if slighted),
  **battlefields** appear where battles are fought.
- **Burials:** the dead are buried in their family's chapel (women with their
  husband's family), the great in the local abbey, the fallen on the
  battlefield. A chapel becomes a dig site with its row of tombs.
- Chapels may be dedicated to **local saints** born of legends (below).

## 13. Legends

The world is realistic; its people are not. Memorable events become tales,
first told 5–30 years later:

| Kind | Born from | Example of drift |
|---|---|---|
| Hero | a fighter with kills and battles | 2 kills → 10 → 40 → "a knight of Dalbury … slew a giant" |
| Ghost | a murder (60% if secret) | the ghost names the true killer, or the man wrongly accused; later blame moves to another house |
| Saint | a very pious founder of a holy place | miracles accumulate; a martyr if killed; chapels get dedicated to him |
| Haunted field | a bloody battle | the dead multiply; a local hero leads them |
| Curse | a plague | blamed on the least pious house head; later early deaths in that house become "proof" |

A tale is a set of facts (subject, culprit, kill count, monster, miracles)
that **drift one at a time** every ~25 years: numbers grow, names are
forgotten ("a lord of Marfield"), deeds pass to a more famous man, monsters
and miracles appear. Each version is stored with a label: **true,
exaggerated, distorted or invented**. Over 200 years, ~90% of tales stop
matching the truth.

## 14. Truth versus record

Three layers of hidden truth exist, all stored in the history, all
recoverable by the reader:

1. **Secret murders:** the public cause of death versus the real killer.
2. **Hidden parentage:** the recorded father versus the biological one.
3. **Legends:** what people tell versus what happened.

Characters act on what they **believe**: a grudge targets the accused, not
the murderer. This produces the most striking stories, such as this one from
a generated world:

> In 1166, Cedric Dyve fell out with Arnaud Stafford over an insult. In 1170,
> Arnaud Stafford died of a sudden fever, or so it was said. *(In truth,
> Cedric Dyve had murdered him.)* His son accused Simon Mandeville. *(He was
> innocent.)* Ten years later, Merek Esturmy took vengeance for Arnaud,
> killing Simon. It became a blood feud between the Esturmy and the
> Mandeville, which ended in 1198 when William Mandeville married Emma
> Esturmy.

## 15. After the simulation: stories, text, Atlas

(How the text is written, in more depth: [WRITING.md](WRITING.md).)

- **Story sifting** ([src/analysis/sift.ts](../src/analysis/sift.ts)) searches
  the event graph for arcs and scores them: blood feuds, tragic
  misunderstandings (false accusation → innocent killed), unsolved murders,
  usurpations, wars, rise and fall of houses, secret blood (an heir of
  hidden parentage), betrayals by a friend.
- **Narration** ([src/narrate/](../src/narrate)) turns events into text with
  templates: kinship labels relative to the subject ("his stepson"),
  biographies, and stories with time connectors ("three years later").
  It compresses repetition ("after two failed attempts…"). Stories have a
  hook, a prologue when they end in a death, motives from traits, oaths and
  spoken lines, seasons, foreshadowing, the family left behind, an epilogue
  (graves, the tale still told) and a source (the annals of a nearby abbey,
  with its bias). A last pass ([voice.ts](../src/narrate/voice.ts)) uses
  short names after the first mention and pronouns when the subject does
  not change. No language model is used.
- **The history book** ([src/narrate/history.ts](../src/narrate/history.ts))
  tells the world at the scale of centuries. Periods are cut at turning
  points (a plague reaching many towns, a crown lost, a kingdom breaking
  away, a long war), 30 to 70 years each. Each chapter gets a title and a
  topic sentence from what dominated it (*The Great Pestilence*, *The
  Breaking of Abercoed*, *The Wars of Montbon and Everbury*, *The Reign of
  …*), then paragraphs on crowns (only the notable successions), wars (with
  their battles, losses and peace; a war between the same two realms is
  counted, "for the seventh time"), rebellions, pestilence and hunger,
  villages founded and deserted, wealth and the families that lost their
  land, peoples, and the stories the chronicles remember. It uses only the
  public record: no secrets. `strata run` writes it as `history.md`.
- **The Atlas** ([src/atlas/build.ts](../src/atlas/build.ts),
  [atlas/web/](../atlas/web)) pre-renders all text with link markup and
  splits the data into chunks; the browser loads ~1.6 MB first, then small
  files per page.

## 16. How it is tuned

`npm run eval` simulates 8 worlds and checks:

- **invariants** (things that must never happen: a dead man marrying,
  siblings marrying, a cause after its effect, remarriage within the
  mourning year…);
- **determinism** (the same seed twice gives identical output);
- **34 targets**, each with a reason: demographic plausibility (life
  expectancy, infant mortality, marriage ages, fertility), stability of the
  record, and story value (share of adults caught up in a story, length of
  causal chains, number of legends…);
- **differences against a baseline**, to see what a change moved.

`npm run sweep` compares design variants across seeds. Every experiment and
what it taught is logged in [FINDINGS.md](FINDINGS.md).

## What is not simulated (yet)

- **Economy:** no prices, markets or goods moving between towns; trade is a
  value per town, not a flow; no coinage changes, guilds or banks.
- **Religion as an institution:** saints and curses exist as beliefs, but
  there is no church hierarchy, heresy or conversion.
- **Cultures:** one culture and one set of rules (agnatic succession,
  patrilocal marriage). Per-culture rules are planned.
- **Women:** women can now inherit titles (in half the kingdoms), govern
  as regents, rule convents, plot, poison, accuse and broker peace, but they
  never head houses (houses are male-line) and do not fight or duel.
- **Politics:** no councils, courts or offices; no papacy; realms do not
  merge by treaty; claims come only through blood (mother or maternal
  grandfather).
- **Armies and logistics:** battles are abstract (a handful of notable
  combatants, outcome from population and luck).
- **Ordinary individuals:** the background population is a number per
  settlement.
- **Offices and careers:** occupations are per house; there are no offices
  (steward of a lord, captain), apprenticeships or individual careers.
