# Knowledge, secrets and rumours

Strata keeps two histories of the same world: **what happened**, and **what
people knew or believed had happened**. The gap between them is where most of
the drama — and most of the archaeologist's fun — comes from.

Related pages: [HOW_IT_WORKS.md](HOW_IT_WORKS.md) (§11g Intrigue, §11i
Goals, §14 Truth versus record), [WRITING.md](WRITING.md) (how this becomes
text), [HISTORY_FORMAT.md](HISTORY_FORMAT.md) (the `secrets` and `goals`
fields).

## What is modelled, and what is not

It is tempting to imagine every character carrying a full private picture of
the world. Strata does something smaller and cheaper, which turns out to be
enough for stories:

- Most of what happens is **public**: births, marriages, titles, battles, open
  killings. Everyone is assumed to know these. This is the "official record",
  the one the chronicles and the history book tell.
- Some acts are **hidden**: a murder made to look like a fever, an affair, a
  child fathered by a lover, a theft. Each creates a **secret**, and the
  simulation tracks, person by person, **who knows it, since when and how**.
- People can also **believe things that are false**: a wrong accusation, or a
  rumour that blames the wrong man. These beliefs are tracked too.
- Finally, a **goals ledger** records what each person wanted (to avenge, to
  seize a title, to extort…) and whether that goal rested on a false belief.

So a character's view of the world = the public record + the secrets they
know + the lies they believe. There is no per-person memory of ordinary facts
(where someone lives, who married whom) and no forgetting: those would cost a
lot and change few stories. Diol's author, James Ryan, went much further in
*Talk of the Town* (full belief networks with decay and confabulation); Strata
borrows the idea only where it creates plot.

## The life of a secret

1. **The act.** When a hidden act happens, the secret is created with a kind
   (murder, affair, parentage, theft), a culprit, a victim and sometimes an
   accomplice (the unfaithful wife, the mother of the bastard). The culprit
   and the accomplice know it from the start.
2. **Witnesses.** Four times in ten, someone in the same town saw it, "with
   their own eyes", and knows too.
3. **Gossip.** Every year, each person who knows (but is not involved) may let
   it slip to a spouse or a friend. Secrets spread along the social network
   the simulation already keeps (marriages and friendships), so they travel
   through families and circles, not at random.
4. **Deathbed whispers.** Someone dying in bed who knows a secret may confess
   it publicly (more likely if they are the culprit, or pious) — or whisper it
   to a grown child, who now carries it.
5. **The end of a secret.** It becomes public through a revelation (see
   below), a confession, a true accusation, or a husband catching his wife's
   lover. From then on it is part of the official record.

Every step is recorded with its date and its *how* ("heard it from Nest",
"was told by his father on the deathbed"), so the Atlas can show, on each
person's page, **what they knew and how they came to know it**.

## What people do with what they know

Knowledge is not decoration; it changes behaviour:

- **Vengeance.** If close kin of a murdered man (parent, child, sibling,
  spouse) learn who really killed him, they may swear vengeance on the
  culprit, which feeds the existing feud system.
- **Blackmail.** A greedy, dishonest knower may sell his silence: each year
  he takes a tenth of the culprit's purse. A bold, dishonest culprit may
  instead silence him — another hidden murder, another secret.
- **Revelation.** A knower who holds a grudge against the culprit, or an
  honest and pious one, may make it public. The consequences depend on the
  kind: a revealed murder starts a feud; a revealed affair, a husband's
  grudge; a revealed bastard heir, a **challenge** to his inheritance, which
  can cost him his lordship.
- **Plots** use knowledge indirectly: conspirators recruit people who hate the
  target, and a loyal or honest recruit may inform on them instead.

## How information is distorted

Distortion happens in three places.

**Rumours (gossip that changes in the telling).** When a knower passes a
secret on, there is a chance he tells it *his* way, blaming someone he would
like to see blamed: a man he holds a grudge against, a rival, or the head of
a house at feud with the victim's family. The hearer does not learn the
truth; he comes to **believe a lie**, and the rumour keeps spreading from him.
If the hearer is close kin of a murder victim, he may swear vengeance on the
**innocent** man. The innocent man's biography says, as a hidden truth, that
he was whispered about and was innocent; the believer's says what he came to
believe, and that it was not true.

**Wrong accusations.** When a death looks suspicious, the victim's kin may
accuse someone. Often they accuse the right person; otherwise suspicion falls
on an enemy of the victim, or on an outsider. A wrongly accused man may be
hunted down by avengers — the classic *tragic misunderstanding* story.

**Legends.** Public memory drifts too. A tale about a hero or a ghost is
stored as facts that change with each retelling: the number of slain grows,
the hero's name is forgotten, his deeds pass to a more famous man, the
blame for a murder shifts. The Atlas shows every version of a legend with a
label (true, exaggerated, distorted, invented) next to what the record says.

And at the largest scale, **the history book only knows the public record**.
It will tell you a lord died of a fever if that is what the chronicles said.

## Goals: what people wanted

Each year the simulation reads, from the state of the world, what each
person is pursuing:

| Goal | Comes from |
|---|---|
| avenge a death | a grudge for a killed relative or friend |
| settle a score | a grudge over a wife's lover, a lost title, a theft… |
| seize a title | leading a conspiracy |
| conspire | being recruited into one |
| extort | blackmailing someone |
| silence | being blackmailed |
| a lost love | a love that ended in someone else's marriage |

The ledger remembers when each goal began and ended and **how**: achieved,
failed, exposed, the target died first, the holder died first, laid to rest
by a peace marriage, or given up. A goal is flagged **mistaken** when it
rests on a false belief — a vengeance sworn on the wrong man. (Typical
numbers: about 15% of vengeance goals are ever achieved; most end because
someone dies first.)

Goals record motives rather than drive them: the decisions are made by the
systems that own them (feuds, plots, blackmail). The ledger is there so the
reader can see a life as a set of desires and how each turned out.

## Where you see it in the Atlas

On each person's page:

- **What drove him** — his goals, with dates and outcomes
  ("Wanted to avenge his father Ivo on Ranulf Everly — until Ranulf died, in
  1030").
- **What he knew** — the secrets he learned and how, the lies he believed,
  and what he **never knew** about his own life ("Never knew that his son
  Thorir was not his child, but Finn's"; "Died believed a victim of fever;
  Helga had killed him").

Entries that were true at the timeline's year are highlighted as you move the
slider. Anything that was hidden at the time is masked as a *dig here* mark
until you choose to reveal secrets — the reader, like the characters, starts
with the public record. The **open cases** page turns this into a game:
unsolved deaths, doubtful fathers and missing treasures, with the evidence
the record holds, and the truth behind it.

## A worked example (the showcase world, seed 7)

In 1273 Gunnar Svartholm quarrels with Eirik Hrafnung over hunting rights. A
year later Gunnar dies "of a fall from his horse". In truth Eirik murdered
him: a secret. In 1277 Gunnar's brother accuses the wrong man, Brand Gyllen
("Blood calls for blood, and Brand shed it"). Another brother, Bjorn, swears
vengeance and in 1293 kills the innocent Brand, who leaves a widow and six
children. Now it is a blood feud: Brand's sons try to avenge their father,
and one of them dies in the attempt. The public record never learns the
truth, and neither does public memory: the people of Lindvatn still say that
Gunnar's ghost walks at night "crying out that Brand Gyllen poisoned him".
The Atlas lets you dig up what really happened (story "The wrongful
accusation of Brand Gyllen").

## Numbers (a typical 200-year dev world)

Several hundred secrets, mostly affairs; ~3 people know each one; ~340
discoveries (a witness, gossip, a deathbed whisper); ~28 rumours that blame
the wrong person; ~9 blackmails; ~3 public revelations; ~34 deathbed
confessions; ~1,100 goals, of which ~7 rest on a false belief. These are
measured by the evaluation suite on every change.

Code: [src/core/systems/intrigue.ts](../src/core/systems/intrigue.ts)
(secrets, gossip, rumours, blackmail, revelations, conspiracies),
[src/core/systems/goals.ts](../src/core/systems/goals.ts) (the goals
ledger), [src/core/systems/drama.ts](../src/core/systems/drama.ts)
(accusations, vengeance), [src/core/systems/legends.ts](../src/core/systems/legends.ts)
(drifting tales), [src/narrate/mind.ts](../src/narrate/mind.ts) (the text on
person pages).
