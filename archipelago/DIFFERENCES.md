# Différences entre PokeRogue et le client Archipelago

Ce document décrit tout ce que notre client change par rapport au PokeRogue officiel, fichier par fichier, avec un lien vers la ligne de code concernée.

| | |
|---|---|
| Version comparée | PokeRogue officiel **1.12.2.8** (commit `915fae1ee3b`) |
| Notre version | **0.26.0** : commit `ef2898d2e54` (0.25.0), plus la correction du [point 13.1](#131-corrigé--loption-generations-après-un-retour-au-titre). Le reste de la 0.26.0 (`start_with_floor_passes`) est dans l'apworld |
| Code du jeu (`src/`) | 40 fichiers modifiés (+938 / −112 lignes), 27 fichiers ajoutés |
| Images, sons, traductions | aucune différence : les dépôts `assets` et `locales` sont les mêmes que l'officiel |

Les règles de jeu vues du joueur sont dans [README.md](README.md), celles de Blitz dans [BLITZ.md](BLITZ.md). Ici, on parle du code. L'apworld (Python) et le pack PopTracker ne font pas partie du client : ils ne sont cités que lorsqu'ils partagent des données avec lui.

## Sommaire

1. [Comment vérifier](#1-comment-vérifier)
2. [L'idée générale](#2-lidée-générale)
3. [Ce qui change aussi hors du mode Archipelago](#3-ce-qui-change-aussi-hors-du-mode-archipelago)
4. [Le déroulement d'une partie](#4-le-déroulement-dune-partie)
5. [Les 40 fichiers modifiés](#5-les-40-fichiers-modifiés)
6. [Les 27 fichiers ajoutés dans le jeu](#6-les-27-fichiers-ajoutés-dans-le-jeu)
7. [Les options de la seed et le code qui les lit](#7-les-options-de-la-seed-et-le-code-qui-les-lit)
8. [Objets, checks et identifiants](#8-objets-checks-et-identifiants)
9. [Données enregistrées](#9-données-enregistrées)
10. [Échanges avec le serveur](#10-échanges-avec-le-serveur)
11. [Tirages au hasard](#11-tirages-au-hasard)
12. [En dehors du jeu : distribution, outils, tests](#12-en-dehors-du-jeu--distribution-outils-tests)
13. [Points d'attention](#13-points-dattention)

## 1. Comment vérifier

Pour voir le changement exact d'un fichier, depuis le dossier du projet :

```powershell
git diff 915fae1ee3b HEAD -- src/game-mode.ts
```

Pour la liste complète des fichiers changés :

```powershell
git diff --stat 915fae1ee3b HEAD -- src
```

Chaque changement de la partie 5 porte une étiquette qui dit quand il agit :

| Étiquette | Sens |
|---|---|
| **AP** | seulement pendant une partie Archipelago |
| **Blitz**, **Endless**… | seulement si la seed a cette option |
| **TOUS** | dans tous les modes, Classique compris |
| **neutre** | code réorganisé ou ouvert à une extension, sans effet visible hors Archipelago |

Ordre de lecture conseillé : partie 3 (les effets sur le jeu normal), puis [ap-hooks.ts](../src/archipelago/ap-hooks.ts), [archipelago.ts](../src/archipelago/archipelago.ts), [ap-phases.ts](../src/archipelago/ap-phases.ts), et enfin les fichiers modifiés un par un.

## 2. L'idée générale

**Une partie Archipelago est une partie Classique avec un drapeau.** `gameMode.isArchipelago` vaut `true`, et `modeId` reste `CLASSIC`. Tout ce qui n'est pas modifié se comporte donc comme en Classique (dresseurs, rencontres mystères, boutique, difficulté).

Les pièces principales :

| Pièce | Rôle |
|---|---|
| `ArchipelagoClient` ([ap-client.ts:103](../src/archipelago/ap-client.ts#L103)) | parle au serveur (WebSocket). Ne connaît rien au jeu. |
| `ArchipelagoManager`, objet unique `archipelago` ([archipelago.ts:622](../src/archipelago/archipelago.ts#L622)) | cerveau du mode : profil, objets reçus, checks, options de la seed, indices, objectifs. |
| `apHooks` ([ap-hooks.ts:48](../src/archipelago/ap-hooks.ts#L48)) | passerelle entre le jeu et le manager. |
| 5 phases ([ap-phases.ts:54](../src/archipelago/ap-phases.ts#L54)) | étapes insérées dans la file d'actions du jeu (remise d'objets, attente d'un pass…). |
| 4 rencontres mystères | Archipelakazam, Katrod, Professeur Chen, Vieux Maître. |
| Tracker | calcul dans `ap-tracker.ts`, écran dans `ap-tracker-ui-handler.ts`. |

**Pourquoi des hooks ?** Certains fichiers du jeu (`game-mode.ts`, `battle-scene.ts`, `game-data.ts`…) s'importent les uns les autres. S'ils importaient aussi `archipelago.ts`, le jeu ne démarrerait plus. Ils appellent donc `apHooks`, dont les fonctions ne font rien par défaut ; le manager les remplace à sa création ([archipelago.ts:679](../src/archipelago/archipelago.ts#L679)). Les fichiers sans ce problème (phases, menus) importent `archipelago` directement.

**Pourquoi un profil séparé ?** Le Pokédex, les starters et les œufs d'Archipelago ne doivent pas se mélanger à ceux du jeu normal. À l'entrée dans le mode, le jeu met de côté les données Classiques et travaille sur celles du profil Archipelago ; au retour à l'écran titre, il les remet en place (détail dans [game-data.ts](#srcsystemgame-datats)).

## 3. Ce qui change aussi hors du mode Archipelago

C'est la partie à relire en premier si l'on veut s'assurer que le jeu normal n'est pas abîmé.

| Changement | Effet en mode normal |
|---|---|
| Entrée « Archipelago » dans *Nouvelle partie* ([title-phase.ts:160](../src/phases/title-phase.ts#L160)) | toujours affichée |
| Textes trop longs découpés en plusieurs bulles ([message-ui-handler.ts:176](../src/ui/handlers/message-ui-handler.ts#L176)) | **visible partout** : un texte de plus de lignes que la boîte s'affiche en plusieurs fois au lieu de déborder. Ne touche pas les textes contenant des commandes (pause, son, fondu, portrait). |
| Images du biome conservées si le biome suivant est le même ([switch-biome-phase.ts:74](../src/phases/switch-biome-phase.ts#L74)) | aucun en pratique : le jeu normal ne change jamais vers le même biome |
| Icône et couleur propres possibles pour un objet de boutique ([modifier-select-ui-handler.ts:845](../src/ui/handlers/modifier-select-ui-handler.ts#L845)) | aucun : les objets normaux n'ont pas ces champs |
| Longueur maximale réglable d'un champ de formulaire ([form-modal-ui-handler.ts:98](../src/ui/handlers/form-modal-ui-handler.ts#L98)) | aucun : même valeur par défaut |
| Poids des Super Bonbons et Hyper Bonbons calculés au lieu d'être fixes ([init-modifier-pools.ts:62](../src/modifier/init-modifier-pools.ts#L62)) | aucun : pas de plafond hors Archipelago, donc toujours 2 et 4 |
| 4 rencontres mystères de plus dans les tables | jamais tirées hors Archipelago : leur condition est écartée avant le tirage, qui reste le même |
| Fin de combat réorganisée ([victory-phase.ts:116](../src/phases/victory-phase.ts#L116)) | aucun : mêmes récompenses, code déplacé dans une fonction |
| Chargement d'une sauvegarde : le jeu lit d'abord la session pour savoir si elle est Archipelago ([title-phase.ts:290](../src/phases/title-phase.ts#L290)) | une lecture de plus, sans effet visible |

À l'inverse, **une partie Archipelago modifie quelques données du compte normal** : voir le [point 3 des points d'attention](#133-données-partagées-avec-le-compte-normal). 

## 4. Le déroulement d'une partie

**Entrée dans le mode**

1. *Nouvelle partie → Archipelago* appelle `startArchipelago` ([title-phase.ts:217](../src/phases/title-phase.ts#L217)). Sans connexion, le formulaire s'ouvre ; déjà connecté, on passe à la suite.
2. `connect` ([archipelago.ts:741](../src/archipelago/archipelago.ts#L741)) ouvre la connexion, puis `onConnected` ([archipelago.ts:755](../src/archipelago/archipelago.ts#L755)) charge le profil, lit les options de la seed, renvoie les checks faits hors ligne et demande le contenu des emplacements.
3. `activate` ([archipelago.ts:840](../src/archipelago/archipelago.ts#L840)) échange les données Classiques contre celles du profil.
4. Sans aucun Pokémon reçu, un message l'indique et on revient au titre. Sinon l'écran des starters s'ouvre, limité aux Pokémon reçus.
5. `applyArchipelagoChallenges` ([title-phase.ts:458](../src/phases/title-phase.ts#L458)) applique les défis choisis dans le YAML, sans passer en mode Challenge.
6. `startNewRun` ([archipelago.ts:873](../src/archipelago/archipelago.ts#L873)) remet à zéro l'état de la partie.

**Pour chaque étage**

| Moment | Ce qui se passe |
|---|---|
| Création du combat | étage de rencontre forcée ? dresseur pas encore battu en priorité ? membre de la ligue choisi ? |
| Début (`EncounterPhase`) | le biome est mémorisé ; Pokémon manquant proposé au premier étage d'un bloc (Dexsanity) ; à l'étage 1, remise des objets conservés |
| Début de tour (`TurnInitPhase`) | pièges, effets et DeathLinks reçus sont appliqués, puis le tour recommence |
| Capture, éclosion, don, évolution | check Dexsanity |
| Dresseur battu | check Trainersanity, puis indice s'il s'agit d'un dresseur clé |
| Combat gagné (`BattleEndPhase`) | checks de l'étage et du biome, envoyés tout de suite pour que la réponse arrive avant la remise des objets |
| Récompenses | la boutique propose aussi des objets Archipelago ; en Blitz, une seconde phase de récompense suit |
| Étage multiple de 10 (`SelectBiomePhase`) | téléportation, Biome Sanity, Biome Passes, Ticket Vol, couleurs des destinations |
| Passage à l'étage suivant (`NewBattlePhase`) | checks de l'étage s'ils ne sont pas déjà partis (fuite, rencontre mystère…), remise des objets reçus, attente du Floor Pass si besoin, puis combat suivant |

**Fin de partie**

- Boss final battu : l'objectif est vérifié ([archipelago.ts:1642](../src/archipelago/archipelago.ts#L1642)). En Endless, la partie continue depuis la Ville.
- Défaite : un DeathLink part si l'option est active ([archipelago.ts:2204](../src/archipelago/archipelago.ts#L2204)).
- Retour au titre : `deactivate` ([archipelago.ts:864](../src/archipelago/archipelago.ts#L864)) remet les données Classiques. La connexion reste ouverte.

## 5. Les 40 fichiers modifiés

### Règles du jeu

#### `src/game-mode.ts`

Le fichier le plus important : il répond à « quel combat a lieu à quel étage ». Sans les options Blitz, Endless et `more_champions`, chaque fonction rend la même valeur que l'original.

| Changement | Quand | Code |
|---|---|---|
| Drapeau `isArchipelago` | AP | ([game-mode.ts:67](../src/game-mode.ts#L67)) |
| `isBlitz` et `isArchipelagoEndless` : l'option de la seed, lue par les hooks. À ne pas confondre avec `isEndless`, le mode Infini d'origine. | AP | ([game-mode.ts:85](../src/game-mode.ts#L85)) |
| `isRunWonAt` : la partie est-elle gagnée à cet étage ? Jamais en Endless. | neutre | ([game-mode.ts:99](../src/game-mode.ts#L99)) |
| `isPastFinalWave` : sécurité d'origine « au-delà de 200, on a gagné », désactivée en Endless | neutre | ([game-mode.ts:104](../src/game-mode.ts#L104)) |
| `getVirtualWave` : étage × 2 en Blitz. Sert à la difficulté, aux paliers de boutique et aux plages des rencontres mystères. | Blitz | ([game-mode.ts:112](../src/game-mode.ts#L112)) |
| `getFixedBossWave` : étage Classique d'un combat d'histoire → son étage dans cette partie | Blitz | ([game-mode.ts:117](../src/game-mode.ts#L117)) |
| `getClassicFixedWave` : l'inverse (`-1` s'il n'y a pas de combat d'histoire) | Blitz | ([game-mode.ts:125](../src/game-mode.ts#L125)) |
| `isGymWave` : étages des Champions d'Arène. Remplace le calcul `waveIndex % 30` répété à trois endroits. | Blitz | ([game-mode.ts:130](../src/game-mode.ts#L130)) |
| `isExtraLeaderWave` : Champion d'Arène supplémentaire | `more_champions` | ([game-mode.ts:138](../src/game-mode.ts#L138)) |
| `isWaveTrainer` : ces deux types d'étage sont toujours un combat de dresseur, et aucun dresseur ordinaire n'apparaît juste à côté d'un étage de Champion | Blitz, `more_champions` | ([game-mode.ts:289](../src/game-mode.ts#L289)) |
| `isTrainerBoss` : et ce dresseur est tiré parmi les Champions | Blitz, `more_champions` | ([game-mode.ts:334](../src/game-mode.ts#L334)) |
| `getWaveForDifficulty` passe par l'étage virtuel : niveaux ennemis, plafond de niveau, force des dresseurs | Blitz | ([game-mode.ts:269](../src/game-mode.ts#L269)) |
| `isWaveFinal` : 100 en Blitz, tous les multiples de 200 en Endless, 200 sinon | Blitz, Endless | ([game-mode.ts:368](../src/game-mode.ts#L368)) |
| `isFixedBattle` et `getFixedBattle` cherchent le combat à son étage Classique | Blitz | ([game-mode.ts:432](../src/game-mode.ts#L432)) |
| `getName` renvoie « Archipelago » | AP | ([game-mode.ts:491](../src/game-mode.ts#L491)) |
| Rencontres mystères entre les étages 5 et 90 au lieu de 10 à 180 | Blitz | ([game-mode.ts:512](../src/game-mode.ts#L512)) |

#### `src/battle-scene.ts`

| Changement | Quand | Code |
|---|---|---|
| Combats de la ligue : le dresseur vient de la ligue choisie pour la partie, s'il reste quelqu'un à y battre | Trainersanity | ([battle-scene.ts:1400](../src/battle-scene.ts#L1400)) |
| Le tirage de l'équipe d'un combat d'histoire utilise son étage Classique, pour que les combats suivants d'une même équipe (sbires, Conseil 4) restent cohérents en Blitz | Blitz | ([battle-scene.ts:1410](../src/battle-scene.ts#L1410)) |
| Dresseurs ordinaires demandés avec `isRegularBattle = true`, pour donner la priorité à ceux qui ne sont pas battus | Trainersanity | ([battle-scene.ts:1469](../src/battle-scene.ts#L1469)) |
| Texte « Biome - étage » suivi du nombre de Pokémon à obtenir ici | Dexsanity | ([battle-scene.ts:2165](../src/battle-scene.ts#L2165)) |
| `getLevelHardCap` : niveau maximal des bonbons = 105 % du plafond de niveau, arrondi au supérieur ; illimité ailleurs | AP | ([battle-scene.ts:2317](../src/battle-scene.ts#L2317)) |
| Étage de rencontre forcée : il devient une rencontre mystère, sans tirage | AP | ([battle-scene.ts:3453](../src/battle-scene.ts#L3453)) |
| Et cette rencontre est celle qui est prévue | AP | ([battle-scene.ts:3535](../src/battle-scene.ts#L3535)) |

#### `src/battle.ts` et `src/phases/money-reward-phase.ts`

- **Blitz** : l'argent ramassé ([battle.ts:202](../src/battle.ts#L202)) et l'argent des dresseurs ([money-reward-phase.ts:24](../src/phases/money-reward-phase.ts#L24)) sont doublés. Les prix ne changent pas.

#### `src/constants.ts`

- `ARCHIPELAGO_LEVEL_HARD_CAP_FACTOR = 1.05` ([constants.ts:113](../src/constants.ts#L113)).

#### `src/field/arena.ts`

- **Trainersanity** : `randomTrainerType` fait d'abord le tirage normal, puis cherche dans le biome un dresseur dont le check n'est pas fait ; s'il y en a, il en tire un parmi eux ([arena.ts:538](../src/field/arena.ts#L538)). Signature : ([arena.ts:521](../src/field/arena.ts#L521)).
- Les Champions d'Arène ne remplacent que des Champions d'Arène, et les dresseurs ordinaires que des dresseurs ordinaires.
- Les dresseurs des rencontres mystères ne sont pas concernés : une de ces rencontres a besoin de deux dresseurs différents. D'où le troisième paramètre `isRegularBattle`.

#### `src/data/challenge.ts`

Le défi Monogénération accepte plusieurs générations quand la seed le demande (option `generations`). Tout dépend de `apGenerations.allowed`, qui vaut `null` en temps normal.

- `allowsGeneration` remplace la comparaison directe pour le choix du starter et pour le combat, fusions comprises ([challenge.ts:577](../src/data/challenge.ts#L577)).
- Avec plusieurs générations : pas de ruban ([challenge.ts:582](../src/data/challenge.ts#L582)), pas de restriction sur le sexe de Tarsal et Stalgamin, et les dresseurs habituels au lieu de ceux d'une génération ([challenge.ts:636](../src/data/challenge.ts#L636)).

#### `src/data/mystery-encounters/mystery-encounter-biomes.ts`

- Inscription des 4 rencontres ([mystery-encounter-biomes.ts:280](../src/data/mystery-encounters/mystery-encounter-biomes.ts#L280)).
- Katrod et le Professeur Chen sont dans la liste « tous les biomes » ([mystery-encounter-biomes.ts:185](../src/data/mystery-encounters/mystery-encounter-biomes.ts#L185)).
- Le Vieux Maître est ajouté à tous les biomes sauf la Ville ([mystery-encounter-biomes.ts:332](../src/data/mystery-encounters/mystery-encounter-biomes.ts#L332)).
- Archipelakazam n'est dans aucun biome : il n'arrive que sur son étage forcé.

#### `src/data/mystery-encounters/mystery-encounter-requirements.ts`

- **Blitz** : la condition « entre tel et tel étage » compare l'étage virtuel, car les plages sont écrites pour 200 étages ([mystery-encounter-requirements.ts:250](../src/data/mystery-encounters/mystery-encounter-requirements.ts#L250)).

#### `src/data/trainers/trainer-config.ts` et `trainer-party-template.ts`

- **Blitz** : les 5 chefs de la Team Star comparaient l'étage à 66 pour choisir la forme de Vrombotor ; ils demandent maintenant l'étage réel de ce combat ([trainer-config.ts:3377](../src/data/trainers/trainer-config.ts#L3377)).
- **Blitz** : même principe pour la taille des équipes de sbires ([trainer-party-template.ts:274](../src/data/trainers/trainer-party-template.ts#L274)).

#### `src/enums/mystery-encounter-type.ts` et `src/enums/ui-mode.ts`

- Quatre types de rencontre ([mystery-encounter-type.ts:34](../src/enums/mystery-encounter-type.ts#L34)) et deux écrans, connexion et tracker ([ui-mode.ts:50](../src/enums/ui-mode.ts#L50)). Ajoutés **en fin de liste** : les numéros enregistrés dans les sauvegardes existantes restent valables.

### Objets et boutique

#### `src/modifier/modifier.ts`

- **AP** : un bonbon ne dépasse jamais le plafond ; `apply` renvoie `false` s'il n'y a aucun niveau à gagner ([modifier.ts:2269](../src/modifier/modifier.ts#L2269)). Un Pokémon déjà au-dessus garde son niveau.

#### `src/modifier/modifier-type.ts`

| Changement | Quand | Code |
|---|---|---|
| L'écran d'équipe refuse un bonbon à un Pokémon au plafond | AP | ([modifier-type.ts:905](../src/modifier/modifier-type.ts#L905)) |
| La description des deux bonbons indique le niveau maximal | AP | ([modifier-type.ts:917](../src/modifier/modifier-type.ts#L917)) (et la même chose pour l'Hyper Bonbon) |
| Les paliers de la boutique normale suivent l'étage virtuel | Blitz | ([modifier-type.ts:2637](../src/modifier/modifier-type.ts#L2637)) |
| Les objets Archipelago sont ajoutés **après** les objets normaux, pour ne pas décaler leur position | AP | ([modifier-type.ts:2645](../src/modifier/modifier-type.ts#L2645)) |

#### `src/modifier/init-modifier-pools.ts`

- **AP** : les Super Bonbons et Hyper Bonbons ne sont plus proposés en récompense quand toute l'équipe est au plafond ([init-modifier-pools.ts:72](../src/modifier/init-modifier-pools.ts#L72)).

#### `src/ui/handlers/modifier-select-ui-handler.ts`

| Changement | Quand | Code |
|---|---|---|
| Texte « Objets AP en boutique : N » au-dessus de *Relancer*, mis à jour après chaque achat | AP | ([modifier-select-ui-handler.ts:242](../src/ui/handlers/modifier-select-ui-handler.ts#L242)) |
| Icône propre à l'objet (logo Archipelago, Cœur ou Cellule de Zygarde) | AP | ([modifier-select-ui-handler.ts:845](../src/ui/handlers/modifier-select-ui-handler.ts#L845)) |
| Couleur du nom selon l'importance de l'objet | AP | ([modifier-select-ui-handler.ts:865](../src/ui/handlers/modifier-select-ui-handler.ts#L865)) |
| Un objet Archipelago acheté devient grisé, avec « VENDU » à la place du prix | AP | ([modifier-select-ui-handler.ts:1085](../src/ui/handlers/modifier-select-ui-handler.ts#L1085)) |

### Étapes du combat

#### `src/phase-manager.ts`

- Les 5 phases Archipelago sont inscrites, ce qui permet de les appeler par leur nom ([phase-manager.ts:134](../src/phase-manager.ts#L134)).

#### `src/phases/title-phase.ts`

| Changement | Quand | Code |
|---|---|---|
| Au retour au titre, remise en place des données Classiques | AP | ([title-phase.ts:58](../src/phases/title-phase.ts#L58)) |
| Entrée « Archipelago » | TOUS | ([title-phase.ts:160](../src/phases/title-phase.ts#L160)) |
| `startArchipelago` : connexion, vérification des starters, lancement | AP | ([title-phase.ts:217](../src/phases/title-phase.ts#L217)) |
| `ensureArchipelagoSession` : avant de charger une sauvegarde Archipelago, exige la connexion et la bonne seed | AP | ([title-phase.ts:255](../src/phases/title-phase.ts#L255)) |
| `loadSaveSlot` : lit la session pour savoir si elle est Archipelago | TOUS | ([title-phase.ts:286](../src/phases/title-phase.ts#L286)) |
| `applyArchipelagoChallenges` : valeurs des défis venues de la seed. « Nouveau Départ » et les valeurs hors limites sont ignorés. | AP | ([title-phase.ts:458](../src/phases/title-phase.ts#L458)) |
| `end` : pose le drapeau `isArchipelago` | AP | ([title-phase.ts:478](../src/phases/title-phase.ts#L478)) |

#### `src/phases/select-starter-phase.ts`

- **AP** : appelle `startNewRun` au départ ([select-starter-phase.ts:114](../src/phases/select-starter-phase.ts#L114)).

#### `src/phases/encounter-phase.ts`

| Changement | Quand | Code |
|---|---|---|
| Mémorise le biome de l'étage : quand on le quittera, le décor sera peut-être déjà celui du suivant | AP | ([encounter-phase.ts:65](../src/phases/encounter-phase.ts#L65)) |
| Sécurité « étage 200 dépassé » désactivée en Endless | Endless | ([encounter-phase.ts:69](../src/phases/encounter-phase.ts#L69)) |
| Premier étage de chaque bloc de 10 : Pokémon pas encore obtenu (premier ennemi seulement). Le Filet Doré ne peut pas le remplacer. | Dexsanity | ([encounter-phase.ts:120](../src/phases/encounter-phase.ts#L120)) |
| Étage 1 : remise des objets avant l'envoi du premier Pokémon, pour que le Pointeau ADN soit utilisable | AP | ([encounter-phase.ts:598](../src/phases/encounter-phase.ts#L598)) |

#### `src/phases/turn-init-phase.ts`

- **AP** : remise des objets de l'étage 1 si elle n'a pas eu lieu avant (partie reprise à l'étage 1) ([turn-init-phase.ts:18](../src/phases/turn-init-phase.ts#L18)).
- **AP** : pièges, effets et DeathLinks en attente sont appliqués, puis le tour recommence ([turn-init-phase.ts:28](../src/phases/turn-init-phase.ts#L28)).

#### `src/phases/command-phase.ts`

- **Dexsanity** : on peut lancer des Balls dans la Fin, y compris sur Éthernatos ; l'original l'interdit dans la plupart des cas ([command-phase.ts:375](../src/phases/command-phase.ts#L375)).

#### `src/phases/battle-end-phase.ts`

- **AP** : checks de l'étage envoyés dès la victoire ([battle-end-phase.ts:42](../src/phases/battle-end-phase.ts#L42)).

#### `src/phases/trainer-victory-phase.ts`

- **Trainersanity** : check du dresseur battu ([trainer-victory-phase.ts:25](../src/phases/trainer-victory-phase.ts#L25)).
- **AP** : un dresseur clé donne un indice après sa réplique de défaite ([trainer-victory-phase.ts:102](../src/phases/trainer-victory-phase.ts#L102)).

#### `src/phases/victory-phase.ts`

La condition d'origine est inversée pour plus de clarté (« gagné ? » d'abord), et les récompenses sont déplacées telles quelles dans `pushFloorRewards`. Changements réels :

- **Endless** : après le boss final, `ArchipelagoEndlessPhase` est ajoutée et la partie continue ([victory-phase.ts:65](../src/phases/victory-phase.ts#L65)).
- **Blitz** : la Capsule Scellée et les récompenses d'événement sont données au bon combat d'histoire ([victory-phase.ts:70](../src/phases/victory-phase.ts#L70)).
- **Blitz** : récompenses données deux fois, avec un tirage différent la seconde fois. Aux étages multiples de 10, ce sont les cadeaux fixes (Charme Exp…) qui sont doublés ([victory-phase.ts:97](../src/phases/victory-phase.ts#L97)).

#### `src/phases/select-modifier-phase.ts`

- **Blitz** : paramètre `seedWaveOffset`, qui décale le tirage de la seconde phase de récompense ([select-modifier-phase.ts:50](../src/phases/select-modifier-phase.ts#L50)), utilisé dans `updateSeed` ([select-modifier-phase.ts:434](../src/phases/select-modifier-phase.ts#L434)). Vaut 0 partout ailleurs.

#### `src/phases/new-battle-phase.ts`

- **AP** : au premier passage, la phase envoie les checks, puis se remplace par : remise d'objets → barrière → elle-même avec `archipelagoChecked = true` ([new-battle-phase.ts:18](../src/phases/new-battle-phase.ts#L18)).

#### `src/phases/select-biome-phase.ts`

Dans l'ordre où le code décide :

1. La Fin forcée avant le boss final : inchangée.
2. **AP** : téléportation choisie avec Archipelakazam ([select-biome-phase.ts:50](../src/phases/select-biome-phase.ts#L50)).
3. **Biome Sanity** : on part de l'*emplacement* qui contient le biome actuel, et chaque lien mène au biome posé à l'arrivée ([select-biome-phase.ts:69](../src/phases/select-biome-phase.ts#L69)).
4. **Endless** : la Fin mène à la Ville ([select-biome-phase.ts:70](../src/phases/select-biome-phase.ts#L70)).
5. **Biome Passes** : `selectArchipelagoBiome` ne garde que les biomes débloqués ([select-biome-phase.ts:156](../src/phases/select-biome-phase.ts#L156)). Aucun débloqué : retour à la Ville avec un message. Avec la Carte, la Ville est toujours proposée ; sans elle, le choix est tiré au sort.
6. **Ticket Vol** : avec la Carte, les biomes déjà visités s'ajoutent ([select-biome-phase.ts:80](../src/phases/select-biome-phase.ts#L80)).
7. **AP** : avec la Carte, `showBiomeChoices` affiche les noms en couleur ([select-biome-phase.ts:183](../src/phases/select-biome-phase.ts#L183)).
8. Sinon, code d'origine.

#### `src/phases/switch-biome-phase.ts`

- **TOUS** : ne supprime pas les images du biome quand on y reste (Ville → Ville) ([switch-biome-phase.ts:74](../src/phases/switch-biome-phase.ts#L74)).

#### `src/phases/game-over-phase.ts`

- **Endless** : sécurité « étage 200 dépassé » désactivée ([game-over-phase.ts:55](../src/phases/game-over-phase.ts#L55)).
- **AP** : victoire → vérification de l'objectif ([game-over-phase.ts:60](../src/phases/game-over-phase.ts#L60)) ; défaite → DeathLink ([game-over-phase.ts:77](../src/phases/game-over-phase.ts#L77)). Les défaites particulières de certaines rencontres mystères, qui ne terminent pas la partie, n'en envoient pas.

### Sauvegarde

#### `src/system/game-data.ts`

| Changement | Quand | Code |
|---|---|---|
| `swapInArchipelagoProfile` : met de côté Pokédex, starters et œufs Classiques, et pose ceux du profil | AP | ([game-data.ts:166](../src/system/game-data.ts#L166)) |
| `swapOutArchipelagoProfile` : enregistre le profil et remet les données Classiques | AP | ([game-data.ts:178](../src/system/game-data.ts#L178)) |
| `createArchipelagoProfileData` et `completeArchipelagoProfileData` : profil vide, et ajout des Pokémon apparus avec une mise à jour du jeu | AP | ([game-data.ts:193](../src/system/game-data.ts#L193)) |
| `getSystemSaveData` : la sauvegarde du compte écrit **toujours** les données Classiques, même profil actif | AP | ([game-data.ts:242](../src/system/game-data.ts#L242)) |
| `initParsedSystem` : remet d'abord les données Classiques, sinon *Sauver & quitter* mélangerait les deux Pokédex | AP | ([game-data.ts:427](../src/system/game-data.ts#L427)) |
| La sauvegarde de partie contient l'état Archipelago… | AP | ([game-data.ts:873](../src/system/game-data.ts#L873)) |
| … relu au chargement, qui repose aussi le drapeau `isArchipelago` | AP | ([game-data.ts:978](../src/system/game-data.ts#L978)) |
| `setPokemonCaught` : prévient le manager (Dexsanity) | AP | ([game-data.ts:1708](../src/system/game-data.ts#L1708)) |
| `setPokemonSpeciesCaught` : une capture **ne débloque pas** de starter, seulement un compteur. Une éclosion suit le code normal et débloque dans le profil. | AP | ([game-data.ts:1735](../src/system/game-data.ts#L1735)) |

#### `src/@types/save-data.ts`

- Champ facultatif `archipelago` dans la sauvegarde de partie ([save-data.ts:47](../src/@types/save-data.ts#L47)).

### Interface

#### `src/ui/ui.ts`

- Inscription des deux nouveaux écrans, sans fondu à l'ouverture ([ui.ts:190](../src/ui/ui.ts#L190)).

#### `src/ui-inputs.ts`

- **AP** : le menu reste ouvrable pendant l'attente d'un pass, notamment pour *Sauver & quitter* ([ui-inputs.ts:194](../src/ui-inputs.ts#L194)).

#### `src/ui/handlers/menu-ui-handler.ts`

- **AP** : entrée « Tracker AP », cachée hors Archipelago ([menu-ui-handler.ts:89](../src/ui/handlers/menu-ui-handler.ts#L89)). Elle ouvre l'écran du tracker ([menu-ui-handler.ts:595](../src/ui/handlers/menu-ui-handler.ts#L595)).

#### `src/ui/handlers/message-ui-handler.ts` et `form-modal-ui-handler.ts`

- **TOUS** : textes longs en plusieurs bulles ([message-ui-handler.ts:176](../src/ui/handlers/message-ui-handler.ts#L176)).
- **neutre** : `maxLength` par champ, car l'adresse d'un serveur dépasse les 20 caractères d'origine ([form-modal-ui-handler.ts:220](../src/ui/handlers/form-modal-ui-handler.ts#L220)).

#### `src/ui/handlers/starter-select-ui-handler.ts`

- **AP** : cadre doré autour des starters donnés au départ, placé sous le cadre Pokérus ([starter-select-ui-handler.ts:2774](../src/ui/handlers/starter-select-ui-handler.ts#L2774)). La liste est lue à l'ouverture de l'écran ([starter-select-ui-handler.ts:589](../src/ui/handlers/starter-select-ui-handler.ts#L589)) et les cadres sont placés à chaque défilement ([starter-select-ui-handler.ts:2565](../src/ui/handlers/starter-select-ui-handler.ts#L2565)).

#### `src/ui/utils/starter-select-ui-utils.ts`

- **AP** : points d'équipe = 10 + nombre de *Starter Limit +1* reçus, 30 au maximum ([starter-select-ui-utils.ts:450](../src/ui/utils/starter-select-ui-utils.ts#L450)).

## 6. Les 27 fichiers ajoutés dans le jeu

### `src/archipelago/archipelago.ts`

#### Hors de la classe

- Constantes et étages lus dans `ap-data.json`, plages des rencontres forcées ([archipelago.ts:152](../src/archipelago/archipelago.ts#L152)).
- `ApItemCategory` : les 12 familles d'objets, qui décident de leur traitement ([archipelago.ts:83](../src/archipelago/archipelago.ts#L83)).
- `getApItemDef` : du numéro d'un objet à sa description. Cherche dans la table, puis parmi les Biome Passes, puis parmi les Pokémon ([archipelago.ts:249](../src/archipelago/archipelago.ts#L249)). `getBiomePassItemId`, `getPokemonItemId` et `isApStarterSpecies` l'accompagnent.
- `get…LocationId` : numéro de chaque type de check (partie 8) ([archipelago.ts:278](../src/archipelago/archipelago.ts#L278)).
- `getItemCount` et `formatItemCounts` : regroupent les objets identiques (« Poké Ball ×20 ») ([archipelago.ts:232](../src/archipelago/archipelago.ts#L232)).
- `createShopItemType` : objet de boutique Archipelago ([archipelago.ts:429](../src/archipelago/archipelago.ts#L429)). Sa classe est créée au premier usage, car la classe du jeu dont elle hérite n'existe pas encore au chargement.
- `getClassificationTint` : doré = progression, bleu = utile, rouge = piège, gris = le reste ([archipelago.ts:525](../src/archipelago/archipelago.ts#L525)).
- `ensure…Texture` et `ensureSingleFrameAtlas` : enregistrent les images embarquées dans le code ([archipelago.ts:539](../src/archipelago/archipelago.ts#L539)).

#### Connexion et profil

| Méthode | Ce qu'elle fait |
|---|---|
| `connect`, `disconnect`, `getLastConnection` ([archipelago.ts:733](../src/archipelago/archipelago.ts#L733)) | ouvre la connexion ; retient serveur et slot, **jamais le mot de passe** |
| `onConnected` ([archipelago.ts:755](../src/archipelago/archipelago.ts#L755)) | à la connexion **et à chaque reconnexion** : profil, options, DeathLink, déblocages, checks hors ligne, objectif, contenu des emplacements |
| `loadProfile`, `saveProfile`, `getProfileKey` ([archipelago.ts:797](../src/archipelago/archipelago.ts#L797)) | profil dans le navigateur, un par seed et par slot. Un profil illisible est remplacé par un vide. |
| `activate`, `deactivate` ([archipelago.ts:840](../src/archipelago/archipelago.ts#L840)) | entre dans le mode, en sort |
| `startNewRun`, `getSessionState`, `restoreSessionState` ([archipelago.ts:884](../src/archipelago/archipelago.ts#L884)) | état propre à une partie, enregistré avec elle |
| `isActive`, `isConnected` ([archipelago.ts:721](../src/archipelago/archipelago.ts#L721)) | mode en cours ? connexion ouverte ? |
| `validateSession` ([archipelago.ts:905](../src/archipelago/archipelago.ts#L905)) | refuse de charger une sauvegarde d'une autre seed ou d'un autre slot |

#### Objets reçus

| Méthode | Ce qu'elle fait |
|---|---|
| `onReceivedItems` ([archipelago.ts:917](../src/archipelago/archipelago.ts#L917)) | tient la liste complète ; s'il manque des objets, redemande tout au serveur |
| `applyReceivedUnlocks`, `unlockSpecies` ([archipelago.ts:1007](../src/archipelago/archipelago.ts#L1007)) | débloque les starters reçus : non chromatique, premier talent, une nature neutre, IV à 15 au moins |
| `applyStarterBonuses`, `hasStarterBonus` ([archipelago.ts:963](../src/archipelago/archipelago.ts#L963)) | option `starter_bonus_unlock` : passifs, talents, capacités Œuf, chromatiques, natures |
| `getPendingDeliveries` ([archipelago.ts:1284](../src/archipelago/archipelago.ts#L1284)) | objets restant à donner. Objet *conservé* : une fois par partie. Objet *unique* : une seule fois en tout. |
| `markDelivered` ([archipelago.ts:1326](../src/archipelago/archipelago.ts#L1326)) | note qu'un objet a été donné |
| `grantKeptItems` ([archipelago.ts:1460](../src/archipelago/archipelago.ts#L1460)) | donne d'un coup, à l'étage 1, les objets conservés sans Pokémon à choisir |
| `isStackFull`, `grantMoneyInstead` ([archipelago.ts:1486](../src/archipelago/archipelago.ts#L1486)) | objet déjà au maximum → argent (une Pépite) |
| `addEgg` ([archipelago.ts:1405](../src/archipelago/archipelago.ts#L1405)) | ajoute un œuf au profil, 99 au plus ; `fast_egg` divise l'attente par 10 |
| `resolveModifierType` ([archipelago.ts:1426](../src/archipelago/archipelago.ts#L1426)) | retrouve l'objet du jeu à partir de sa clé (`LEFTOVERS`…) |
| `shouldHandleRunStart`, `markRunStartHandled` ([archipelago.ts:1445](../src/archipelago/archipelago.ts#L1445)) | la remise de l'étage 1 n'a lieu qu'une fois |
| `consumeAnnouncements`, `acknowledgeFloorPasses`, `acknowledgePokemonUnlocks` ([archipelago.ts:1339](../src/archipelago/archipelago.ts#L1339)) | messages pour ce qui n'est pas un objet du jeu : Pokémon, pass, Limite d'équipe, Ticket Vol, Zygarde, objectif |
| `getReceivedMessage`, `getSenderName` ([archipelago.ts:1390](../src/archipelago/archipelago.ts#L1390)) | textes « Reçu X de Y » |
| `hasUnlockedStarters`, `getStartingSpecies` ([archipelago.ts:1188](../src/archipelago/archipelago.ts#L1188)) | a-t-on un starter ? lesquels étaient donnés au départ ? |

#### Progression : étages et biomes

| Méthode | Ce qu'elle fait |
|---|---|
| `getFloorPassCount`, `getMaxWave`, `getPassesNeededFor` ([archipelago.ts:1036](../src/archipelago/archipelago.ts#L1036)) | N pass ouvrent les étages jusqu'à (N + 1) × 10 |
| `canAdvanceFrom` ([archipelago.ts:1063](../src/archipelago/archipelago.ts#L1063)) | peut-on passer à l'étage suivant ? Toujours oui en Endless après le boss final. |
| `isEndPassRequired`, `hasEndPass`, `isEndPassMissingFor` ([archipelago.ts:1074](../src/archipelago/archipelago.ts#L1074)) | option `biome_passes: end_only` |
| `isBiomePassesEnabled`, `hasBiomePass` ([archipelago.ts:1100](../src/archipelago/archipelago.ts#L1100)) | la Ville et la Fin n'ont jamais besoin de pass avec `biome_passes: true` |
| `hasMap` ([archipelago.ts:1109](../src/archipelago/archipelago.ts#L1109)) | la Carte est-elle reçue ? (sert au tracker) |
| `hasFlyTicket`, `getFlyTicketBiomes`, `markBiomeVisited`, `isBiomeEntered` ([archipelago.ts:1136](../src/archipelago/archipelago.ts#L1136)) | biomes « visités » (10e étage franchi) pour le Ticket Vol ; biomes « entrés » pour la couleur verte |
| `getTeleportBiomes`, `setTeleportBiome`, `takeTeleportBiome` ([archipelago.ts:1164](../src/archipelago/archipelago.ts#L1164)) | téléportation d'Archipelakazam, utilisée une seule fois |
| `getBiomeMap`, `getBiomePlace`, `mapBiomeLinks` ([archipelago.ts:1232](../src/archipelago/archipelago.ts#L1232)) | Biome Sanity. Tous les liens y sont proposés à coup sûr, même ceux qui sont aléatoires dans le jeu. |
| `getStarterValueLimit` ([archipelago.ts:1173](../src/archipelago/archipelago.ts#L1173)) | points d'équipe, 10 à 30 |
| `getGenerations`, `getSingleGeneration`, `getChallengeValues` ([archipelago.ts:1244](../src/archipelago/archipelago.ts#L1244)) | défis de la seed |
| `isBlitz`, `isEndless`, `getFinalWave`, `getFloorChecks`, `getLocationMode` ([archipelago.ts:1053](../src/archipelago/archipelago.ts#L1053)) | options simples |

#### Checks et objectifs

| Méthode | Ce qu'elle fait |
|---|---|
| `checkLocation`, `isLocationChecked` ([archipelago.ts:1520](../src/archipelago/archipelago.ts#L1520)) | enregistre puis envoie un check. Un check déjà fait est ignoré. |
| `checkLocationsWithNotice` ([archipelago.ts:1535](../src/archipelago/archipelago.ts#L1535)) | pareil, avec le panneau « Envoyé ». Une erreur d'affichage ne bloque pas le jeu. |
| `hasUnconfirmedChecks` ([archipelago.ts:1571](../src/archipelago/archipelago.ts#L1571)) | le serveur a-t-il répondu à tout ? |
| `onWaveStarted`, `onWaveCleared` ([archipelago.ts:1598](../src/archipelago/archipelago.ts#L1598)) | checks d'étage et de biome. L'étage du boss final n'a pas de check. |
| `onBonusRewardPhase` ([archipelago.ts:1629](../src/archipelago/archipelago.ts#L1629)) | Blitz : second check de l'étage et nouveaux objets en boutique |
| `getGoal`, `getGoals`, `hasGoal`, `getGoalProgress`, `getZygardeProgress` ([archipelago.ts:1675](../src/archipelago/archipelago.ts#L1675)) | avancement. `insanity` = tous les autres objectifs de la liste, donc aussi ceux qu'on ajouterait plus tard. |
| `checkGoal`, `sendGoal`, `onFinalBossDefeated` ([archipelago.ts:1694](../src/archipelago/archipelago.ts#L1694)) | envoie l'objectif une seule fois, quand tout est rempli |
| `getItemTexture`, `getScoutedItem` ([archipelago.ts:1706](../src/archipelago/archipelago.ts#L1706)) | icône et contenu d'un emplacement |

#### Dexsanity

| Méthode | Ce qu'elle fait |
|---|---|
| `getDexsanityMode`, `getDexsanitySpecies`, `getDexsanityTarget` ([archipelago.ts:1744](../src/archipelago/archipelago.ts#L1744)) | quel check pour quel Pokémon : le starter de sa lignée (`starters`) ou lui-même (`all`) |
| `onPokemonObtained` ([archipelago.ts:1781](../src/archipelago/archipelago.ts#L1781)) | envoie le check. Une évolution ne compte qu'avec `all`. |
| `getDexsanityEncounter` ([archipelago.ts:1808](../src/archipelago/archipelago.ts#L1808)) | Pokémon proposé au premier étage d'un bloc. Dans la Fin : n'importe lequel qui manque. |
| `allowsEndCatch`, `getMissingDexsanitySpecies`, `isDexsanityMissing`, `isDexsanityComplete` ([archipelago.ts:1758](../src/archipelago/archipelago.ts#L1758)) | questions simples |

#### Trainersanity et Champions

| Méthode | Ce qu'elle fait |
|---|---|
| `getTrainersanityTrainers`, `getUnbeatenTrainers` ([archipelago.ts:1843](../src/archipelago/archipelago.ts#L1843)) | liste, et ceux qui restent |
| `onTrainerDefeated` ([archipelago.ts:1849](../src/archipelago/archipelago.ts#L1849)) | envoie le check. Lévy et Tatia comptent tous les deux. |
| `drawLeagueTrainer` ([archipelago.ts:1880](../src/archipelago/archipelago.ts#L1880)) | au premier combat de la ligue, choisit un jeu dont il reste quelqu'un à battre, et le garde pour toute la partie |
| `isMoreChampionsEnabled`, `isExtraLeaderFloor`, `hasExtraLeader` ([archipelago.ts:1909](../src/archipelago/archipelago.ts#L1909)) | Champion supplémentaire au 9e étage des blocs qui n'en ont pas, si le biome en a un et qu'il en reste un à battre |

#### Rencontres forcées et indices

| Méthode | Ce qu'elle fait |
|---|---|
| `getFateWave`, `getOakWave`, `getKatrodWave`, `drawForcedWave` ([archipelago.ts:2017](../src/archipelago/archipelago.ts#L2017)) | étage tiré de la seed de la partie. Jamais un étage de boss, de Champion, de combat d'histoire, ni le premier d'un bloc. |
| `isFateEncounterEnabled`, `isOakEncounterEnabled`, `isKatrodEncounterEnabled` ([archipelago.ts:2009](../src/archipelago/archipelago.ts#L2009)) | la rencontre est-elle possible ? |
| `takeFatePassHint` ([archipelago.ts:2041](../src/archipelago/archipelago.ts#L2041)) | « Un pass » : où est un de mes pass. Aussi inscrit dans la liste des indices du serveur. |
| `takeFateLocalHint`, `pickFateLocalHint`, `getFatePlace` ([archipelago.ts:2088](../src/archipelago/archipelago.ts#L2088)) | « Un objet important » : où il est chez moi et pour qui, sans dire lequel |
| `takeFateRegionHint`, `pickFateRegionHint` ([archipelago.ts:2143](../src/archipelago/archipelago.ts#L2143)) | « Trouver la voie » : région d'un autre monde où un objet m'attend |
| `getFateFallback`, `isItemReceivedFrom` ([archipelago.ts:2073](../src/archipelago/archipelago.ts#L2073)) | rien à dire sur la question posée → un autre type d'indice |
| `isTrainerHintsEnabled`, `isHintTrainer`, `takeTrainerHint`, `pickTrainerHint` ([archipelago.ts:2284](../src/archipelago/archipelago.ts#L2284)) | indice d'un dresseur clé, fixé à la génération. Une erreur ne bloque jamais la fin du combat. |
| `getTrainerHintLocations`, `getTrainerHintKey` ([archipelago.ts:2254](../src/archipelago/archipelago.ts#L2254)) | clé `fixed_<étage>` ou `gym_<n>` |
| `pickRandomTrainerHint` ([archipelago.ts:2317](../src/archipelago/archipelago.ts#L2317)) | anciennes seeds seulement : indice au hasard |
| `describeLocation`, `formatHint` ([archipelago.ts:2343](../src/archipelago/archipelago.ts#L2343)) | texte lisible d'un emplacement |

#### DeathLink et boutique

| Méthode | Ce qu'elle fait |
|---|---|
| `isDeathLinkEnabled`, `onBounced`, `takeDeathLinks`, `hasPendingBattleEvents` ([archipelago.ts:2180](../src/archipelago/archipelago.ts#L2180)) | reçoit les DeathLinks, ignore l'écho du sien et ceux reçus hors d'une partie Archipelago |
| `onRunLost`, `markDeathLinkKnockOut` ([archipelago.ts:2199](../src/archipelago/archipelago.ts#L2199)) | envoie un DeathLink, sauf si la défaite vient d'un DeathLink reçu |
| `getShopItemCount`, `getShopItemsPerVisit`, `getShopItemsPerTier`, `getShopTierWaves`, `getShopCostPercent` ([archipelago.ts:2394](../src/archipelago/archipelago.ts#L2394)) | options de la boutique |
| `getAvailableShopItemCount`, `getShopItemFirstWave`, `getShopItemsLeft`, `getAllShopLocationIds` ([archipelago.ts:2403](../src/archipelago/archipelago.ts#L2403)) | objets débloqués à cet étage, et restants |
| `getShopOptions` ([archipelago.ts:2448](../src/archipelago/archipelago.ts#L2448)) | objets affichés. La liste est gardée pour tout l'étage, afin que l'écran et l'achat voient la même. |

### `src/archipelago/ap-hooks.ts`

Les 15 fonctions de la passerelle, et la forme de l'état enregistré avec la partie (`ApSessionState`).

| Hook | Appelé par |
|---|---|
| `getSessionState`, `restoreSessionState`, `onPokemonObtained` | `game-data.ts` |
| `getShopOptions`, `getLevelHardCapInfo` | `modifier-type.ts` |
| `getSoldLabel`, `getShopInfo` | `modifier-select-ui-handler.ts` |
| `getStarterValueLimit` | `starter-select-ui-utils.ts` |
| `isBlitz`, `isEndless`, `isExtraLeaderWave` | `game-mode.ts` |
| `getUnbeatenTrainers` | `arena.ts` |
| `getLeagueTrainer`, `getForcedMysteryEncounter`, `getBiomeInfo` | `battle-scene.ts` |

`getBiomeInfo` est le seul à être rempli par le tracker et non par le manager ([ap-tracker.ts:778](../src/archipelago/ap-tracker.ts#L778)).

### `src/archipelago/ap-client.ts`

- `connect` essaie `wss://` puis `ws://` (l'inverse en local ; seulement `wss://` depuis une page `https`) ([ap-client.ts:180](../src/archipelago/ap-client.ts#L180)). Port 38281 par défaut. Un refus du serveur (slot, mot de passe) arrête les essais.
- Délai de 10 secondes par essai ([ap-client.ts:197](../src/archipelago/ap-client.ts#L197)).
- Reconnexion automatique après 2 secondes, délai doublé à chaque échec, 30 secondes au plus ([ap-client.ts:259](../src/archipelago/ap-client.ts#L259)).
- `handlePacket` traite les messages reçus ([ap-client.ts:313](../src/archipelago/ap-client.ts#L313)) ; les noms d'objets et d'emplacements viennent du `DataPackage`, demandé avant de considérer la connexion comme prête.

### `src/archipelago/ap-phases.ts`

| Phase | Ce qu'elle fait |
|---|---|
| `ArchipelagoGatePhase` ([ap-phases.ts:54](../src/archipelago/ap-phases.ts#L54)) | bloque tant que le Floor Pass ou l'End Pass manque. Vérifie toutes les secondes ; A ou B ouvre l'équipe ; s'arrête si on quitte par le menu. |
| `ArchipelagoReceivePhase` ([ap-phases.ts:150](../src/archipelago/ap-phases.ts#L150)) | remise des objets, détaillée ci-dessous |
| `ArchipelagoBattleEventPhase` ([ap-phases.ts:595](../src/archipelago/ap-phases.ts#L595)) | pièges, effets et DeathLinks sur le premier Pokémon actif |
| `ArchipelagoBonusRewardPhase` ([ap-phases.ts:786](../src/archipelago/ap-phases.ts#L786)) | Blitz : entre les deux récompenses |
| `ArchipelagoEndlessPhase` ([ap-phases.ts:800](../src/archipelago/ap-phases.ts#L800)) | Endless : objectif envoyé, déblocages d'une victoire Classique (Mini Trou Noir, Évoluroc), puis la partie continue |

**Remise des objets**, dans l'ordre :

1. Attendre jusqu'à 2 secondes que le serveur confirme les checks ([ap-phases.ts:174](../src/archipelago/ap-phases.ts#L174)).
2. Annonces, puis objets conservés à l'étage 1 ([ap-phases.ts:182](../src/archipelago/ap-phases.ts#L182)).
3. Objets sans choix, d'un coup, avec un message par expéditeur ([ap-phases.ts:211](../src/archipelago/ap-phases.ts#L211)).
4. Objets à donner à un Pokémon, un par un ([ap-phases.ts:290](../src/archipelago/ap-phases.ts#L290)). L'objet est marqué « donné » **avant** le choix : le refuser le fait perdre.
5. Entre deux, ceux devenus inutiles sont vendus ensemble ([ap-phases.ts:331](../src/archipelago/ap-phases.ts#L331)).

`isUselessDelivery` et `isUselessConsumable` décident de ce qui est inutile : soin sans blessé, objet tenu que personne ne peut porter en plus, bonbon au plafond ([ap-phases.ts:452](../src/archipelago/ap-phases.ts#L452)). `selectTarget` et `selectFusion` reprennent les écrans d'équipe de la boutique normale. `showItemInUse` affiche le rappel de l'objet en cours.

**Pièges et effets** : des tables font correspondre chaque objet à un statut, un effet de terrain, une météo ou un champ ([ap-phases.ts:523](../src/archipelago/ap-phases.ts#L523)) ; `applyEvent` traite les cas particuliers ([ap-phases.ts:633](../src/archipelago/ap-phases.ts#L633)). Si rien ne se passe, un message le dit.

### `src/archipelago/blitz.ts`

Uniquement des constantes et la table des combats d'histoire ([blitz.ts:28](../src/archipelago/blitz.ts#L28)) : 100 étages, étage virtuel × 2, argent × 2, Champions aux étages 10, 25, 40, 55, 70 et 80.

### Rencontres mystères

Leurs textes sont dans le code, en français et en anglais (anglais pour les autres langues), et ajoutés au jeu quand la rencontre commence.

| Fichier | Quand | Choix |
|---|---|---|
| `ap-fate-encounter.ts` ([ap-fate-encounter.ts:157](../src/archipelago/ap-fate-encounter.ts#L157)) | une fois par partie, étages 41 à 99 (Blitz : 21 à 49) | trois types d'indice, ou téléportation vers un biome débloqué |
| `ap-oak-encounter.ts` ([ap-oak-encounter.ts:238](../src/archipelago/ap-oak-encounter.ts#L238)) | avec Dexsanity, une fois par partie, étages 11 à 39 (Blitz : 11 à 19) ; peut revenir une fois au hasard | trois Pokémon manquants sans type commun et de coûts différents, ou 31 Balls |
| `ap-katrod-encounter.ts` ([ap-katrod-encounter.ts:453](../src/archipelago/ap-katrod-encounter.ts#L453)) | une partie sur 8, étages 11 à 189 (Blitz : 11 à 89) | partage (Exp. Balance, vitamines, −20 % d'argent), équipe aléatoire, combat à 6 Pokémon, ou boutique |
| `ap-old-master-encounter.ts` ([ap-old-master-encounter.ts:478](../src/archipelago/ap-old-master-encounter.ts#L478)) | rencontre commune, étages 30 à 180 (Blitz : 15 à 90) | capacité de CT, type Téracristal, Méga-Évolution ou Dynamax, chacun avec un coût ; ou babioles |

À vérifier dans ces fichiers :

- `pickOakOffers` cherche le trio, sinon une paire, sinon un seul Pokémon ([ap-oak-encounter.ts:147](../src/archipelago/ap-oak-encounter.ts#L147)) ; `giveOffer` le donne comme une capture.
- `getKatrodPartyConfig` contient l'équipe de Katrod ([ap-katrod-encounter.ts:341](../src/archipelago/ap-katrod-encounter.ts#L341)) ; `getValidAbilities` et `getValidMoves` listent ce que le mélange évite.
- `getSurpassForms` ne propose que les formes permises par le Méga-Bracelet et le Poignet Dynamax possédés ([ap-old-master-encounter.ts:233](../src/archipelago/ap-old-master-encounter.ts#L233)). Les coûts sont dans `payImprovise`, `payAdapt` et `paySurpass`.

### Tracker

- `ap-tracker.ts` calcule l'état de chaque check. La classe `Reach` reprend les règles de l'apworld : étages, chemins entre biomes, Champions, Ticket Vol ([ap-tracker.ts:166](../src/archipelago/ap-tracker.ts#L166)). **Toute règle changée dans l'apworld doit l'être aussi ici et dans le pack PopTracker.**
- `getTrackerTabs` construit les onglets selon les options ([ap-tracker.ts:600](../src/archipelago/ap-tracker.ts#L600)) ; `makeTab` compte une seule fois un Pokémon ou un dresseur présent dans plusieurs biomes, avec son meilleur état ([ap-tracker.ts:82](../src/archipelago/ap-tracker.ts#L82)).
- `getBiomeChoiceHints` donne la couleur des destinations ([ap-tracker.ts:677](../src/archipelago/ap-tracker.ts#L677)) ; `countDexLeftInBiome` le nombre affiché à côté de l'étage ([ap-tracker.ts:431](../src/archipelago/ap-tracker.ts#L431)).
- `src/ui/handlers/ap-tracker-ui-handler.ts` est l'écran : onglets, listes, détail, touches ([ap-tracker-ui-handler.ts:418](../src/ui/handlers/ap-tracker-ui-handler.ts#L418)).
- `src/ui/containers/ap-dex-grid.ts` est la grille d'icônes des Pokémon, `src/ui/containers/ap-biome-map.ts` le dessin de la carte.
- `src/archipelago/ap-biome-map.ts` contient les positions et les chemins de la carte (à ne pas confondre avec le précédent).

### Petits fichiers

| Fichier | Rôle |
|---|---|
| `ap-data.json` | tous les objets, leurs numéros et les constantes, partagés avec l'apworld |
| `ap-messages.ts` | textes français et anglais ; `apText` choisit la langue ([ap-messages.ts:282](../src/archipelago/ap-messages.ts#L282)) |
| `ap-check-bar.ts` | panneau « Envoyé » en haut à droite, 4 objets à la fois, 5 secondes ([ap-check-bar.ts:43](../src/archipelago/ap-check-bar.ts#L43)) |
| `ap-trainers.ts` | dresseurs et ligues de Trainersanity, lus dans `archipelago/trainer-data.json` |
| `ap-generations.ts` | générations permises, lu par `challenge.ts` |
| `ap-biome-choice.ts` | couleur et italique des destinations |
| `ap-start-cursor.ts` | fabrique le cadre doré en recolorant le cadre Pokérus |
| `ap-icon.ts` | logo Archipelago, Cœur et Cellule de Zygarde |
| `ap-fate-sprite.ts`, `ap-katrod-sprite.ts`, `ap-oak-sprite.ts`, `ap-old-master-sprite.ts` | images des personnages, produites par les scripts de `archipelago/tools/` |
| `src/ui/handlers/archipelago-connect-ui-handler.ts` | formulaire de connexion ; garde la saisie après une erreur |

## 7. Les options de la seed et le code qui les lit

À la connexion, le serveur envoie les `slot_data` préparées par l'apworld. Voici tout ce que le client y lit. Quand une valeur manque (ancienne seed), le client prend celle de la colonne « Par défaut ».

| Clé | Par défaut | Lue par |
|---|---|---|
| `location_mode` | étages | `getLocationMode` |
| `floor_checks` | 1 | `getFloorChecks` |
| `final_wave` | 200 | `getFinalWave` |
| `blitz`, `endless` | non | `isBlitz`, `isEndless` |
| `goal`, `core_goal`, `cell_goal` | Éthernatos, 0, 0 | `getGoal`, `getZygardeProgress` |
| `biome_passes`, `end_pass` | non | `isBiomePassesEnabled`, `isEndPassRequired` |
| `biome_map` | vide | `getBiomeMap` |
| `challenges`, `generations` | aucun | `getChallengeValues`, `getGenerations`, `getSingleGeneration` |
| `starter_bonus_unlock` | aucun | `hasStarterBonus` |
| `starting_pokemon` | inventaire de départ | `getStartingSpecies` |
| `shop_item_count`, `shop_items_per_visit`, `shop_items_per_tier`, `shop_cost_percent`, `shop_tier_waves` | 0, 1, 0, 100, table du jeu | méthodes `getShop…` |
| `dexsanity`, `dexsanity_species` | non, vide | `getDexsanityMode`, `getDexsanitySpecies` |
| `trainersanity_trainers`, `more_champions` | vide, non | `getTrainersanityTrainers`, `isMoreChampionsEnabled` |
| `death_link` | non | `isDeathLinkEnabled` |
| `trainer_hints`, `trainer_hint_locations` | oui, indice au hasard | `isTrainerHintsEnabled`, `getTrainerHintLocations` |
| `fate_encounter`, `fate_pass_hints`, `fate_local_hints`, `fate_item_region_hints` | non, vides | `isFateEncounterEnabled` et `takeFate…` |
| `katrod_encounter` | non | `isKatrodEncounterEnabled` |

Les autres options du YAML (`pokemon_in_pool`, `trap_percent`, `start_with_map`, `start_with_floor_passes`…) n'agissent qu'à la génération : le client n'en sait rien. Les objets de départ lui arrivent à la connexion, comme n'importe quel objet reçu.

## 8. Objets, checks et identifiants

Tous les numéros partent de `base_id = 8571000`.

| Objets | Décalage | Traitement |
|---|---|---|
| Floor Pass | 1 | ouvre 10 étages |
| Starter Limit +1 | 2 | +1 point d'équipe |
| Ticket Vol | 3 | biomes déjà visités proposés |
| Cœur et Cellule de Zygarde | 4, 5 | objectif |
| 29 consommables | 100 à 128 | donnés une fois ; à chaque partie pour les Super Bonbons, Balls, pépites et le Pointeau ADN |
| 15 objets tenus | 200 à 214 | à chaque partie, sauf le Grelot Zen (une fois) |
| 20 bonus | 300 à 319 | à chaque partie |
| 5 œufs | 400 à 404 | œufs du profil |
| 20 pièges | 500 à 519 | prochain tour de combat |
| 27 effets | 600 à 626 | prochain tour de combat |
| Biome Pass | 700 + biome | ouvre un biome (750 : la Fin) |
| Pokémon | 10000 + espèce | débloque un starter |

| Checks | Décalage |
|---|---|
| Étage terminé | 0 + étage |
| Objet de boutique | 1000 + rang |
| Étage d'un biome | 2000 + biome × 10 + étage − 1 |
| Second check d'un étage | 3000 + étage |
| Dresseur | 4000 + dresseur |
| Pokémon du Pokédex | 10000 + espèce |

Un objet et un check peuvent avoir le même numéro : Archipelago les range séparément.

## 9. Données enregistrées

**Dans le navigateur (`localStorage`)**, en plus des sauvegardes normales :

| Clé | Contenu |
|---|---|
| `ap_profile_<seed>_<slot>` | le profil ([archipelago.ts:340](../src/archipelago/archipelago.ts#L340)) |
| `ap_last_connection` | dernier serveur et dernier slot |
| `ap_client_uuid` | identifiant au hasard, envoyé au serveur |

Le profil contient : Pokédex, starters, œufs, objets uniques déjà donnés, annonces déjà faites, checks faits, objectif atteint, boss final battu, indices déjà montrés, biomes visités et entrés.

**Dans la sauvegarde de partie** : seed et slot (pour refuser une autre connexion), objets conservés déjà donnés, ligue choisie, téléportation prévue.

**Rien d'autre ne sort du navigateur** vers Archipelago que ce qui est décrit dans la partie suivante.

## 10. Échanges avec le serveur

| Envoyé | Quand |
|---|---|
| `Connect` | connexion : slot, mot de passe, identifiant, version 0.5.1 du protocole |
| `GetDataPackage` | noms des objets et emplacements des jeux présents |
| `LocationChecks` | checks |
| `LocationScouts` | contenu de la boutique et des emplacements restants ; indices des dresseurs (inscrits au serveur) |
| `CreateHints` | indice « Un pass » d'Archipelakazam |
| `Say` | jamais : prévu dans le code, mais rien ne l'appelle |
| `StatusUpdate` | en jeu, puis objectif atteint |
| `ConnectUpdate` | active DeathLink |
| `Bounce` | DeathLink : nom du slot, heure et étage de la défaite |
| `Sync` | si des objets manquent |

| Reçu | Traitement |
|---|---|
| `RoomInfo`, `Connected`, `ConnectionRefused` | connexion |
| `ReceivedItems` | `onReceivedItems` |
| `LocationInfo` | mémorise le contenu des emplacements |
| `RoomUpdate` | checks confirmés, noms des joueurs |
| `DataPackage` | noms |
| `PrintJSON` | écrit dans la console du navigateur, pas à l'écran |
| `Bounced` | DeathLink |
| `InvalidPacket` | avertissement dans la console |

## 11. Tirages au hasard

Le jeu tire tout d'une « seed de partie », pour que recharger une sauvegarde redonne la même chose.

| Tirage | Suit la seed de la partie ? |
|---|---|
| Étages d'Archipelakazam, du Professeur Chen et de Katrod | oui, avec un décalage propre : les autres tirages ne bougent pas |
| Pokémon de Dexsanity, dresseurs de Trainersanity, ligue, choix de biome | oui |
| Pokémon du Professeur Chen, mélange de Katrod, vitamines du Vieux Maître | oui |
| Pièges et effets (statistique, durée, objet perdu) | **non, exprès** : un événement du multiworld ne doit pas changer la suite de la partie |
| Indice de dresseur des anciennes seeds | non |

Une seed de partie jouée en Archipelago ne donne donc pas la même partie qu'en Classique dès que Dexsanity ou Trainersanity agissent.

## 12. En dehors du jeu : distribution, outils, tests

| Fichier | Rôle |
|---|---|
| `.github/workflows/deploy-ap-client.yml` | publie la version en ligne à chaque envoi sur `main` |
| `archipelago/client/build-client.mjs` | fabrique le dossier jouable sans installation (`vite build --mode app` : sans compte) |
| `archipelago/client/serve.mjs`, `pokerogue.bat` | petit serveur local sur le port 8000, accessible de ce seul ordinateur. Changer de port ferait « disparaître » les sauvegardes. |
| `archipelago/client/patch-manifest.mjs` | nom et adresse de l'application installable |
| `archipelago/generate-apworld-data.mjs` | produit `data.py` et `trainer-data.json` à partir du jeu |
| `scripts/archipelago-dex-exporter/` | produit `dex-data.json` |
| `archipelago/dex-data.json`, `trainer-data.json` | lus aussi par le jeu (tracker, Trainersanity) |
| `archipelago/tools/` | images d'origine et scripts qui les convertissent en code |
| `archipelago/yaml/` | modèles d'options |
| `.ls-lint.yml`, `REUSE.toml`, `LICENSES/` | exception de nommage pour le pack PopTracker ; licences de nos fichiers |

**Après une mise à jour de PokeRogue**, relancer l'exportateur puis le générateur : la liste des Pokémon et des dresseurs en dépend.

**Tests** : 14 fichiers.

| Fichier | Vérifie |
|---|---|
| `archipelago/fate-hints` | les trois types d'indice et leurs solutions de repli |
| `archipelago/game-length` | fin de partie normale et Endless |
| `archipelago/generations` | défi à plusieurs générations (deuxième partie et reconnexion comprises), starters de départ |
| `archipelago/goals` | chaque objectif, `insanity`, reconnexion |
| `archipelago/level-hard-cap` | plafond des bonbons, et rien ne change ailleurs |
| `archipelago/old-master` | les quatre choix |
| `archipelago/receive-and-katrod`, `receive-healing` | regroupement et vente des objets, fréquence de Katrod |
| `archipelago/teleport` | biomes proposés, sauvegarde, annulation |
| `archipelago/tracker` | états, chemins, carte, couleurs |
| `archipelago/trainersanity` | priorités, ligue, checks, Champions supplémentaires |
| `battle/archipelago-end-catching` | capture dans la Fin |
| `mystery-encounter/…/archipelago-katrod-encounter`, `archipelago-oak-encounter` | ces deux rencontres |

**Sans test automatique** : le client réseau, les phases d'attente et de remise à choix, les pièges et effets, DeathLink, la table des combats de Blitz (seuls l'étage final et l'équipe du Conseil 4 sont testés), les Biome Passes et le Ticket Vol dans `SelectBiomePhase`, l'échange des données dans `game-data.ts`, le formulaire. C'est là qu'une relecture est la plus utile.

**État au moment d'écrire** : les 88 tests de ces fichiers passent. La commande se termine quand même en erreur (code 1), à cause d'un accès à `localStorage` dans `src/i18n.ts` une fois le test fini. Ce fichier est celui de l'officiel, et un test sans rapport avec Archipelago (`splash`) donne la même erreur.

## 13. Points d'attention

Trouvés en écrivant ce document. Le premier est corrigé ; 13.2 et 13.5 sont laissés ainsi volontairement.

### 13.1 Corrigé : l'option `generations` après un retour au titre

Concernait les seeds qui autorisent **plusieurs** générations, mais pas toutes. Présent dans la version 0.25.0 publiée.

- Les générations permises étaient posées à la connexion et effacées au retour au titre. La deuxième partie lancée sans recharger la page n'acceptait donc plus que la première génération de la liste.
- Une reconnexion automatique depuis l'écran titre les remettait hors du mode, et élargissait le défi Monogénération du jeu normal.

Elles sont maintenant posées à chaque entrée dans le mode, par `activate` ([archipelago.ts:851](../src/archipelago/archipelago.ts#L851)), et effacées à la sortie, par `deactivate` ([archipelago.ts:866](../src/archipelago/archipelago.ts#L866)). Un test de `generations.test.ts` couvre les deux cas.

### 13.2 Le gacha d'œufs reste accessible en Archipelago

Le menu n'est pas filtré ([menu-ui-handler.ts:81](../src/ui/handlers/menu-ui-handler.ts#L81)). Comme les œufs du profil sont en place, des œufs tirés avec les bons du **compte normal** vont dans le profil Archipelago, et leur éclosion y débloque des starters que le multiworld n'a pas envoyés. C'est un choix assumé : un joueur peut obtenir par ce biais des Pokémon hors logique, y compris des checks de Dexsanity.

### 13.3 Données partagées avec le compte normal

Seuls le Pokédex, les starters et les œufs sont séparés. Une partie Archipelago modifie donc aussi, pour le compte normal : statistiques, succès, bons d'œuf, déblocages (mode Infini, Évoluroc…). Elle apparaît comme partie Classique dans l'historique.

### 13.4 Changer de serveur ou de slot

Une fois connecté, *Archipelago* ne montre plus le formulaire. Pour changer de slot, il faut recharger la page ; `disconnect` existe mais rien ne l'appelle.

### 13.5 DeathLink et bouton « Réessayer »

Le DeathLink part dès la défaite, avant la question « Réessayer le combat ? » ([game-over-phase.ts:77](../src/phases/game-over-phase.ts#L77)). Avec les nouvelles tentatives activées, chaque échec en envoie un. C'est un choix assumé.

### 13.6 Relance de la seconde récompense en Blitz

Le décalage `seedWaveOffset` n'est pas transmis à la relance ([select-modifier-phase.ts:207](../src/phases/select-modifier-phase.ts#L207)). Sans gravité : une relance ne réinitialise pas le tirage, elle le poursuit.

### 13.7 Restes à nettoyer

- Code jamais atteint : le cas `fromEgg` dans le bloc Archipelago de `setPokemonSpeciesCaught` ([game-data.ts:1740](../src/system/game-data.ts#L1740)).
- Jamais utilisés : `client.say`, `hasProfile`, `seedName`, `slotName` (du manager) et les textes `modeName`, `connecting`, `endPassName`, `endPassReceived`, `dexObtained`. Le journal `log` est rempli mais jamais affiché.
- Conséquence visible du précédent : aucun message n'annonce l'End Pass sous son propre nom. Il est annoncé comme un Biome Pass ordinaire (« Fin »).
- Commentaires périmés : l'en-tête de `ap-katrod-encounter.ts` parle encore d'une image provisoire ; celui de `getChallengeValues` est placé au-dessus de `getStartingSpecies`.
- `README.md` : cite `egg-lapse-phase.ts` parmi les fichiers modifiés, ce qui n'est plus vrai ; dit que l'excédent d'objets au départ est ignoré, alors que `grantKeptItems` le convertit en argent.
