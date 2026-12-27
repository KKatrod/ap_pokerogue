# Pack PopTracker – PokeRogue Archipelago

Pack [PopTracker](https://github.com/black-sliver/PopTracker) pour le monde Archipelago de PokeRogue
(apworld `archipelago/apworld/pokerogue/`, version 0.5.0). Il affiche les checks faits et restants, avec
l'auto-tracking Archipelago : checks cochés, Floor Passes, Biome Passes et Map reçus, options lues dans
`slot_data`.

Version minimale de PopTracker : 0.26.0 (testé avec 0.36.0).

## Installation

1. Copier le dossier `pokerogue_ap/` dans le dossier `packs` de PopTracker :
   - soit `packs\` à côté de `poptracker.exe` (installation portable, par exemple
     `Documents\Downloads\poptracker_0-28-0_win64\poptracker\packs\`) ;
   - soit `Documents\PopTracker\packs\`.

   On peut aussi zipper le dossier (le zip doit contenir `pokerogue_ap/manifest.json`) et déposer le `.zip`
   au même endroit.
2. Lancer PopTracker, cliquer sur l'icône dossier (*Load Pack*) et choisir **PokeRogue Archipelago Tracker**.
3. Cliquer sur **AP** en haut à gauche, puis entrer l'adresse du serveur (par exemple `localhost:38281` ou
   `archipelago.gg:12345`), le nom du slot et le mot de passe éventuel.

Le pack se connecte en tant que *Tracker* : il n'envoie aucun check et ne prend la place d'aucun client.

## Ce qui est suivi

Onglets :

| Onglet | Contenu |
|---|---|
| **Floors** | Une case par bloc de 10 étages (`Floors 1-10` … `Floors 191-199`) avec les checks `Floor N Cleared` (N = 1 à 199), et `Floor N Bonus` avec `floor_checks: 2`. En Blitz, les blocs au-delà de l'étage 99 et la case de l'étage 100 (boss final, sans check) sont masqués. |
| **Biomes** | Un marqueur par biome avec ses checks `<Biome> - Floor 1` à `<Biome> - Floor 10` (`End` : étages 1 à 9 ; le 10ᵉ est le boss final, l'objectif). |
| **Pokedex** | Avec la Dexsanity : une case par biome, avec les Pokémon de la liste qu'on peut y rencontrer, et une case *Anywhere* pour ceux qui n'apparaissent dans aucun biome (seul le premier étage de la Fin les propose). En mode `starters`, un starter est rangé dans chaque biome où apparaît un Pokémon de sa lignée ; en mode `all`, une espèce est rangée là où elle apparaît, et là où apparaissent ses pré-évolutions. Seuls les Pokémon de `dexsanity_species` (slot data) sont affichés ; un check fait coche le Pokémon dans toutes ses cases. Une case est en logique dès que son biome est atteignable (passes d'étage, et Biome Passes avec `biome_passes: true`), ou que la Fin l'est. |
| **Trainers** | Avec la Trainersanity : une case par biome (Champions d'Arène et classes de dresseurs) et une par ligue (Conseil des 4 et Maître), avec les dresseurs de `trainersanity_trainers` (slot data). Même logique que l'apworld. |
| **Zygarde** | Deux compteurs, Cœurs et Cellules, avec les objectifs `zygarde_hunt` et `insanity` ; ils s'arrêtent au nombre demandé (`core_goal`, `cell_goal`). |
| **Shop** | Les checks `Shop Item N`, regroupés par tier de la boutique (Tier 1 : étages 1-20, Tier 2 : 21-50, 51-80, 81-110, 111-140, 141-170, Tier 7 : 171-199 ; en Blitz : 1, 11, 26, 41, 56, 71 et 86). |

Les variantes viennent de `slot_data.location_mode`, appliqué à la connexion :

| `location_mode` | Checks affichés |
|---|---|
| `0` (`floors`) | Floors + Shop |
| `1` (`biome_floors`) | Biomes + Shop |
| `2` (`both`) | Floors + Biomes + Shop |

Le panneau *Settings (from the server)* montre les valeurs lues dans `slot_data` : mode (FL, BI, F+B),
`biome_passes` (BP, allumé avec `biome_passes: true`), `end_pass` (EP, allumé avec `biome_passes: end_only`), `blitz` (BZ, allumé en Blitz), `floor_checks` (FC, 1 ou 2),
`shop_item_count` (SH), `shop_items_per_tier` (/T), `shop_items_per_visit` (/V) `dexsanity` (DX, DX:S, DX:A), `trainersanity` (TR) et `more_champions` (+GL). Une fois connecté, ces réglages
viennent du serveur et un clic dessus est annulé. Sans connexion, on peut les régler à la main (clic gauche /
clic droit). Les valeurs par défaut sont celles de l'apworld (floors, pas de Biome Passes, pas de Blitz, 1 check
par étage, 70, 10, 1).

Objets suivis :

- **Progressive Floor Pass** : compteur de 0 à 19 (9 suffisent en Blitz). Avec `start_with_floor_passes`, ils arrivent
  avec l'inventaire de départ : le compteur est plein dès la connexion.
- **Map** : la Map de départ (`start_with_map`) arrive avec l'inventaire de départ, elle est donc aussi
  détectée.
- **Biome Pass - <Biome>** : un par biome sauf Town et End, soit 33. Ils sont dans le groupe *Biome Passes*,
  classés par bloc, avec une abréviation du biome (PLA = Plains, TG = Tall Grass, etc.). Le groupe reste
  affiché sans l'option, mais il ne sert alors à rien.
- **Biome Pass - End** (END, à côté de la Map) : le seul pass avec `biome_passes: end_only`.

## Logique

Elle suit l'apworld (`__init__.py`) :

- **Étages** : le bloc k (étages 10k+1 à 10k+10) demande k `Progressive Floor Pass`. `Floor N Bonus` suit la
  même règle que `Floor N Cleared`.
- **Blitz** (option `blitz`, voir `archipelago/BLITZ.md`) : la partie s'arrête à l'étage 100, End occupe le bloc 9
  (9 passes au lieu de 19) et les tiers de boutique commencent aux étages 1, 11, 26, 41, 56, 71 et 86.
- **Biomes** : les étages d'un biome sont disponibles dès le premier bloc où ce biome peut être atteint
  (`BIOME_DEPTHS` : parcours en largeur depuis Town sur les liens de biomes de `data.py` ; End est forcé au
  bloc 19). L'onglet affiche pour chaque biome ce bloc et le nombre de passes demandé.
- **Shop** : la boutique débloque `shop_items_per_tier` items à chaque tier de la boutique normale (étages 1,
  21, 51, 81, 111, 141 et 171 ; tous à l'étage 1 si la valeur est 0). L'onglet a une case par tier. Un item
  n'apparaît que dans son tier : chaque tier contient tous les items qu'il peut recevoir, mais le tracker masque
  ceux d'un autre tier avec les réglages de la seed. `Shop Item n` est en logique dès que le premier étage de son
  tier est accessible (`shop_item_wave` de l'apworld, réécrit en Lua dans `scripts/logic.lua`). Une boutique ne
  propose que `shop_items_per_visit` items, mais les achats restent acquis d'une run à l'autre : plusieurs runs
  permettent donc d'acheter tous les items du tier. Les items au-delà de `shop_item_count` sont masqués.

- **Biome Passes** (option `biome_passes`) : un biome n'est accessible que par un chemin depuis Town dont
  chaque biome a son Biome Pass. Il faut aussi un Floor Pass par changement de biome (`can_reach_biome` de
  l'apworld, réécrit en Lua dans `scripts/logic.lua`). Par exemple, Tall Grass demande les passes de Plains,
  Grass et Tall Grass, plus 3 Floor Passes. Town n'a pas de passe. End n'en a pas non plus : il reste au bloc 19.
- **Pass de la Fin** (`biome_passes: end_only`) : le dernier bloc d'étages (End) demande tous les Floor Passes et
  le `Biome Pass - End`.


- **Map** : sans elle, le biome suivant est tiré au hasard dès qu'il y a plusieurs chemins. Seuls Town et Plains
  (le seul biome après Town) sont alors en logique, comme dans l'apworld à partir de la 0.25.0. Les biomes que le
  hasard peut donner avec les passes reçus (étages, Pokédex et dresseurs) sont **en jaune** : accessibles mais hors
  logique (*sequence break*). Avec la Map, ils passent en vert. Un biome sans chemin de Biome Passes reste **rouge**,
  car le jeu ne peut pas y mener.

- **Biome Sanity** : les couleurs suivent la carte mélangée de la seed (`biome_map` du slot data). Les flèches de
  l'image et le bloc écrit sur chaque case (*Floors 11-20 - 1 pass*) restent ceux de la carte d'origine : pour voir
  les vrais chemins, utiliser la carte des biomes du tracker en jeu.

Règle propre au tracker, le **Ticket Vol** : avec le `Fly Ticket`, la Map et au moins 2 Floor Passes, tout
biome relié à Town (par des biomes débloqués, avec l'option `biome_passes`) peut être atteint en recommençant
assez de runs. Un biome (et ses cases Pokédex) qui ne serait pas accessible autrement est alors **jaune** (hors
logique) au lieu de rouge. L'apworld n'en tient pas compte.

Couleurs PopTracker habituelles : vert = dans la logique, jaune = hors logique, rouge = inaccessible,
gris = tout est fait.

## Fichiers

```
archipelago/poptracker/
├── README.md                 ce fichier
├── tools/
│   ├── generate_pack.py      génère le pack à partir de apworld/pokerogue/data.py
│   ├── biome_chart_source.png       carte des biomes du wiki (originale)
│   └── biome_chart_positions.json   position des biomes sur cette carte
└── pokerogue_ap/             le pack à copier dans PopTracker
    ├── manifest.json
    ├── items/  locations/  maps/  layouts/  images/
    └── scripts/
        ├── init.lua
        ├── logic.lua                     règles de la boutique, valeurs par défaut des options
        └── autotracking/
            ├── archipelago.lua           gestion de la connexion AP (clear, items, locations)
            └── mapping.lua               (généré) ids des locations et des objets
```

`items/`, `locations/`, `maps/`, `layouts/`, les images générées et `mapping.lua` sont produits par le
générateur : ne pas les modifier à la main. Après un changement de l'apworld (noms, ids, liens de biomes),
relancer depuis la racine du dépôt (Python 3 avec Pillow) :

```powershell
python archipelago/poptracker/tools/generate_pack.py
```

## Carte des biomes

L'onglet **Biomes** utilise la carte des biomes du wiki PokeRogue
(`tools/biome_chart_source.png`), avec un marqueur par biome qui montre les étages restants. Le générateur
pose l'image sur un fond blanc (l'original est transparent) et ajoute une case **End**, absente de la carte.
Il écrit le résultat dans `pokerogue_ap/images/maps/biome_chart.png`. La position des marqueurs est dans
`tools/biome_chart_positions.json` (centre de chaque case, en pixels de l'image 2000×1072). L'onglet
**Biomes (grid)** montre les mêmes checks sous forme de grille, avec le bloc et le nombre de passes de chaque
biome. Sans `biome_chart_source.png`, seule la grille est générée.

La carte vient du wiki PokeRogue, sous licence CC BY-SA 4.0 : ses auteurs, sa licence et les modifications
sont notés dans `pokerogue_ap/images/maps/CREDITS.md`, à garder dans le pack quand on le diffuse.
