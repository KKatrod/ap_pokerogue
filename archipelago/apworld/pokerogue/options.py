from dataclasses import dataclass

from Options import (Choice, DeathLink, DefaultOnToggle, OptionSet, PerGameCommonOptions, Range, Toggle,
                     Visibility)

from .data import DEX_SPECIES, POKEMON


class Goal(Choice):
    """eternatus: beat Eternatus on the last floor (200, or 100 with Blitz).
    pokedex: obtain every Pokemon of the Dexsanity list (needs dexsanity).
    trainer: beat every trainer of the Trainersanity list (needs trainersanity).
    zygarde_hunt: receive the Zygarde Cores and Zygarde Cells scattered in the multiworld (see core_goal, cell_goal
    and extra_cells).
    insanity: every other goal at once (needs dexsanity and trainersanity)."""
    display_name = "Goal"
    option_eternatus = 0
    option_pokedex = 1
    option_trainer = 2
    option_zygarde_hunt = 3
    # Every other option: a new goal is part of it without any change here
    option_insanity = 4
    default = 0


class CoreGoal(Range):
    """Zygarde Cores to receive, with the zygarde_hunt and insanity goals. The item pool holds exactly this number."""
    display_name = "Core Goal"
    range_start = 1
    range_end = 10
    default = 5


class CellGoal(Range):
    """Zygarde Cells to receive, with the zygarde_hunt and insanity goals."""
    display_name = "Cell Goal"
    range_start = 1
    range_end = 255
    default = 95


class ExtraCells(Range):
    """Zygarde Cells added to the item pool on top of cell_goal, with the zygarde_hunt and insanity goals: the hunt can
    be completed without finding every Cell."""
    display_name = "Extra Cells"
    range_start = 0
    range_end = 257
    default = 5


class LocationMode(Choice):
    """Which floor checks exist.
    floors: one check per floor cleared (Floor 1 Cleared ... Floor 199 Cleared).
    biome_floors: one check per floor of each biome (Town - Floor 1 ... Town - Floor 10, Plains - Floor 1...).
    A biome only counts once it can be reached, e.g. Metropolis (after Plains) needs the first Floor Pass.
    both: both kinds of checks."""
    display_name = "Location Mode"
    option_floors = 0
    option_biome_floors = 1
    option_both = 2
    default = 0


class Dexsanity(Choice):
    """Obtaining Pokemon is a check (caught, hatched, given by an event, or evolved with "all").
    false: no Pokedex checks.
    starters: one check per starter not owned at the start, sent by obtaining any Pokemon of its line.
    all: one check per species (evolutions and regional forms included).
    The Mono Generation / Mono Type challenges restrict the list. The first floor of each block of 10 always offers
    a Pokemon of the biome not obtained yet (if any), and the first floor of the End any Pokemon not obtained yet."""
    display_name = "Dexsanity"
    option_false = 0
    option_starters = 1
    option_all = 2
    alias_starter_only = 1
    default = 0


class DexsanityExclude(OptionSet):
    """Pokemon removed from the Dexsanity list, by name (e.g. "Bulbasaur", "Alola Rattata").
    "Legendaries" removes every legendary, sub-legendary and mythical Pokemon."""
    display_name = "Dexsanity Exclude"
    valid_keys = sorted({name for _id, name, *_rest in DEX_SPECIES} | {"Legendaries"})


class Trainersanity(Toggle):
    """Beating each trainer of the trainer_pool list for the first time is a check.
    The game sends the trainers not beaten yet first: the Gym Leaders and trainer classes of the current biome, and a
    league (Elite Four and Champion of the same game) with someone left to beat."""
    display_name = "Trainersanity"


class TrainerPool(OptionSet):
    """Trainers with a check, with trainersanity (any combination of):
    champions: the 74 Gym Leaders, each one met in a single biome (6 Gym Leaders per run, see more_champions).
    elite4: the 58 Elite Four members and Champions of the 10 leagues (only one league with a single generation). A run
    meets one league, on its last floors before the End: 16 runs at least to beat them all.
    trainer: the 49 regular trainer classes, met at random in their biomes. Long and tedious!"""
    display_name = "Trainer Pool"
    valid_keys = ["champions", "elite4", "trainer"]
    default = frozenset({"champions"})


class MoreChampions(Toggle):
    """A Gym Leader in each block of 10 floors (so in each biome visited) instead of one block out of three, up to 18
    per run (8 with blitz). The extra ones come on the 9th floor of the block, in place of a regular battle: no story
    battle, boss or usual Gym Leader is replaced. With trainersanity and the champions, a biome whose Gym Leaders were
    all beaten has no extra one. Harder runs, but works without trainersanity too."""
    display_name = "More Champions"


class ShopItemCount(Range):
    """Total number of Archipelago items that can be bought in the shops (one location each)."""
    display_name = "Shop Item Count"
    range_start = 0
    range_end = 350
    default = 70


class ShopItemsPerTier(Range):
    """Number of Archipelago shop items made available each time the regular shop gets new items
    (floors 1, 21, 51, 81, 111, 141 and 171). 0: every Archipelago shop item is available from floor 1.
    The total is limited to 7 times this value."""
    display_name = "Shop Items Per Tier"
    range_start = 0
    range_end = 50
    default = 10


class ShopItemsPerVisit(Range):
    """How many Archipelago items are offered at most in each shop visit."""
    display_name = "Shop Items Per Visit"
    range_start = 1
    range_end = 3
    default = 1


class ShopCostPercent(Range):
    """Price of an Archipelago shop item, in percent of the money earned in a wave."""
    display_name = "Shop Cost Percent"
    range_start = 10
    range_end = 500
    default = 100


class StartingPokemon(Range):
    """Number of random starter Pokemon you begin with ("random" picks a number between 1 and 10).
    No type appears twice among them (with Mono Type, only their other type counts), and with 2 or more their
    average starter cost stays between 3 and 3.5."""
    display_name = "Starting Pokemon"
    range_start = 1
    range_end = 10
    default = 5


class StartingPokemonMaxCost(Range):
    """Maximum starter cost of the starting Pokemon (legendaries cost 7 to 10).
    At least one starting Pokemon costs 5 or more (or this maximum if it is lower)."""
    display_name = "Starting Pokemon Max Cost"
    range_start = 1
    range_end = 10
    default = 6


class StartWithMap(DefaultOnToggle):
    """Start every run with a Map (lets you choose the next biome).
    false: the Map is an item to find. With checks tied to a biome (biome_floors, Dexsanity, Trainersanity), it is a
    progression item: without it the next biome is random, so only the biomes on a path without any choice (the first
    one after the Town) are in logic."""
    display_name = "Start With Map"


class StartWithFloorPasses(Toggle):
    """Start with every Progressive Floor Pass (19, or 9 with Blitz): no floor is locked, from the first run on. Fillers
    take their place in the pool. Meant for Dexsanity, Trainersanity or the Zygarde hunt, without being held back by
    the floors.
    The Biome Passes are not given: with biome_passes: end_only, the End (and Eternatus) stays locked until its pass is
    found. Without it, the eternatus goal can be completed from the start."""
    display_name = "Start With Floor Passes"


class BonusItemCopies(Range):
    """Copies of each permanent bonus item (Exp. Share, charms, Amulet Coin...) in the item pool.
    Never more than the game allows to hold (e.g. 5 Exp. Share, 1 Mega Bracelet).
    A copy received while the item is already at its maximum is converted into money (like a Nugget)."""
    display_name = "Bonus Item Copies"
    range_start = 1
    range_end = 5
    default = 1


class EggFillerPercent(Range):
    """Percentage of the filler items that are eggs (hatched during Archipelago runs) instead of consumables."""
    display_name = "Egg Filler Percent"
    range_start = 0
    range_end = 100
    default = 25


class EffectFillerPercent(Range):
    """Percentage of the filler items that are positive battle effects
    (Stat Boost, Reflect, Light Screen, Safeguard, Mist), applied at the next turn of a battle."""
    display_name = "Effect Filler Percent"
    range_start = 0
    range_end = 100
    default = 10


class TrapPercent(Range):
    """Percentage of the filler items replaced by traps: money loss, held item drop, status
    (poison, paralysis, burn, sleep, confusion) or stat drop on the active Pokemon."""
    display_name = "Trap Percent"
    range_start = 0
    range_end = 100
    default = 0


class PokemonInPool(Range):
    """Number of starter Pokemon unlocks shuffled into the multiworld (at most every PokeRogue starter)."""
    display_name = "Pokemon In Pool"
    range_start = 0
    range_end = len(POKEMON)  # every PokeRogue starter
    default = 40


class PokemonPoolCosts(Choice):
    """Starter costs of the Pokemon shuffled into the multiworld (pokemon_in_pool).
    unbiased: picked at random among the usable starters, with no bias (most of them cost 2 to 4).
    varied: as many Pokemon of each cost as possible (1 to 10), for a wide range of costs.
    low_cost: mostly cheap Pokemon. high_cost: mostly expensive Pokemon."""
    display_name = "Pokemon Pool Costs"
    option_unbiased = 0
    option_varied = 1
    option_low_cost = 2
    option_high_cost = 3
    default = 0


class BiomePasses(Choice):
    """true: each biome (except the Town and the End) needs its Biome Pass to be visited, on top of the Floor
    Passes. When none of the next biomes is unlocked, you go back to the Town. With the Map, the Town is always one of
    the choices.
    end_only: a single "Biome Pass - End" is needed to enter the End (the last 10 floors), on top of every Floor Pass.
    The other biomes are open."""
    display_name = "Biome Passes"
    option_false = 0
    option_true = 1
    option_end_only = 2
    default = 0


class BiomeSanity(Toggle):
    """Shuffles the biomes: the paths between them keep their shape, but each place of the biome map (except the
    Town, always first, and the End, always last) holds another biome. E.g. the Town may lead to the Volcano, which
    leads to the biomes now placed where the Grass, the Metropolis and the Lake were.
    The destinations offered only sometimes in the base game are always offered. The paths are listed with the
    entrances in the spoiler log, and drawn on the biome map of the in-game tracker."""
    display_name = "Biome Sanity"


class BiomePassPriority(DefaultOnToggle):
    """With Biome Passes (true), the generator places the passes of the biomes close to the Town earlier in the multiworld
    than those of the farther biomes, so the biomes come into logic roughly in the order of a run.
    In PokeRogue, the pass of a biome is never found more than 2 floor blocks after the first block where the biome
    can be visited (e.g. the pass of a biome of floors 11-20 is found by floor 40 at most). In the other games of the
    multiworld, it is only a bias of the item placement."""
    display_name = "Biome Pass Priority"


class GameLength(Choice):
    """Length of a run.
    blitz: the run ends on floor 100 (End biome on floors 91-100, Eternatus on floor 100). Difficulty, story battles,
    Gym Leaders and shop tiers are compressed to fit, every battle gives two reward phases (the Archipelago shop items
    are renewed between them) and the money gained is doubled. 9 Floor Passes instead of 19.
    normal: the run ends on floor 200, with Eternatus.
    endless: same as normal up to Eternatus on floor 200 (which still completes the eternatus goal), then the run goes
    on from the Town until the team is beaten, to look for more Pokemon with Dexsanity. The End and Eternatus come back
    every 200 floors. The checks and the logic are those of normal: nothing is required past floor 200."""
    display_name = "Game Length"
    option_blitz = 0
    option_normal = 1
    option_endless = 2
    default = 1


class Blitz(Toggle):
    """Replaced by game_length: true is the same as game_length: blitz (kept for the older YAML files)."""
    display_name = "Blitz"
    visibility = Visibility.none


class FloorChecks(Range):
    """Checks per floor cleared, with the floors and both location modes: 1 = "Floor N Cleared",
    2 = also "Floor N Bonus" (sent at the second reward phase with Blitz, with the first check otherwise).
    The biome floor checks are not affected."""
    display_name = "Floor Checks"
    range_start = 1
    range_end = 2
    default = 1


class StarterBonusUnlock(OptionSet):
    """Bonuses given to every starter unlocked in the Archipelago profile (received, starting or hatched):
    passives: the passive ability, unlocked and enabled.
    abilities: every ability (second and hidden ability included).
    egg_moves: the 4 egg moves.
    shinies: the shiny forms (every shiny variant the species has).
    natures: every nature.
    fast_egg: the Archipelago eggs hatch 10 times faster (a tenth of the floors)."""
    display_name = "Starter Bonus Unlock"
    valid_keys = ["passives", "abilities", "egg_moves", "shinies", "natures", "fast_egg"]


class StarterLimitItems(Range):
    """Number of "Starter Limit +1" items in the pool: each one raises the starter points of your team by 1
    (10 at first, 30 at most)."""
    display_name = "Starter Limit Items"
    range_start = 0
    range_end = 20
    default = 20


# --- Challenges of the PokeRogue Challenge mode, applied to every Archipelago run (Fresh Start excepted) ---


class MonoGeneration(Choice):
    """[Challenge - Starters] Only Pokemon of this generation can be used.
    The starting Pokemon and the Pokemon in the pool are taken from it."""
    display_name = "Mono Generation"
    option_off = 0
    option_gen_1 = 1
    option_gen_2 = 2
    option_gen_3 = 3
    option_gen_4 = 4
    option_gen_5 = 5
    option_gen_6 = 6
    option_gen_7 = 7
    option_gen_8 = 8
    option_gen_9 = 9
    default = 0


class Generations(OptionSet):
    """[Challenge - Starters] Only Pokemon of these generations can be used (the Mono Generation challenge, with
    several generations). The starting Pokemon, the Pokemon in the pool and the Dexsanity list are taken from them.
    Keep every generation for no restriction. mono_generation, when set, takes precedence."""
    display_name = "Generations"
    valid_keys = [f"gen_{gen}" for gen in range(1, 10)]
    default = frozenset(valid_keys)


class MonoType(Choice):
    """[Challenge - Starters] Only Pokemon of this type can be used.
    The starting Pokemon and the Pokemon in the pool are taken from it."""
    display_name = "Mono Type"
    option_off = 0
    option_normal = 1
    option_fighting = 2
    option_flying = 3
    option_poison = 4
    option_ground = 5
    option_rock = 6
    option_bug = 7
    option_ghost = 8
    option_steel = 9
    option_fire = 10
    option_water = 11
    option_grass = 12
    option_electric = 13
    option_psychic = 14
    option_ice = 15
    option_dragon = 16
    option_dark = 17
    option_fairy = 18
    default = 0


class LimitedSupport(Choice):
    """[Challenge - Difficulty] no_heal: no free healing at the end of each biome (a reward choice instead).
    no_shop: no shop in the rewards (no Archipelago shop items then). both: both."""
    display_name = "Limited Support"
    option_off = 0
    option_no_heal = 1
    option_no_shop = 2
    option_both = 3
    default = 0


class LimitedCatch(Toggle):
    """[Challenge - Difficulty] Only the first Pokemon of each biome can join the team."""
    display_name = "Limited Catch"


class Hardcore(Toggle):
    """[Challenge - Difficulty] Fainted Pokemon can no longer be revived."""
    display_name = "Hardcore"


class MovesetRandomizer(Choice):
    """[Challenge - Randomizer] Randomizes the level up moves of each species.
    lite: also removes the move requirement of move-based evolutions."""
    display_name = "Moveset Randomizer"
    option_off = 0
    option_on = 1
    option_lite = 2
    default = 0


class AbilityRandomizer(Choice):
    """[Challenge - Randomizer] abilities: randomizes the abilities of each species. all: abilities and passives.
    lite: abilities and passives, except the abilities that change forms."""
    display_name = "Ability Randomizer"
    option_off = 0
    option_abilities = 1
    option_all = 2
    option_lite = 3
    default = 0


class InverseBattle(Toggle):
    """[Challenge - Gimmick] Type matchups are reversed and no type is immune to another."""
    display_name = "Inverse Battle"


class FlipStat(Toggle):
    """[Challenge - Gimmick] HP and Speed, Attack and Sp. Def, Defense and Sp. Atk are swapped."""
    display_name = "Flip Stat"


class ActivePassives(Choice):
    """[Challenge - Gimmick] trainers: the Pokemon of trainers have their passive ability.
    all: every Pokemon, yours included."""
    display_name = "Active Passives"
    option_off = 0
    option_trainers = 1
    option_all = 2
    default = 0


class FateEncounter(DefaultOnToggle):
    """Once per run, Archipelakazam offers to "see the fate" (Mystery Encounter, floors 41-99, or 21-49 with Blitz).
    Choices: where one of your Floor / Biome Passes is, where your world holds a progression item (only its owner is
    told, not the item), a region of another player's world holding one of your progression items (Zygarde Cores
    and Cells first with the Zygarde hunt), or a teleport: you choose your next biome among the unlocked ones.
    Each run gives a different hint."""
    display_name = "Fate Encounter"


class KatrodEncounter(DefaultOnToggle):
    """Katrod, a trainer full of passions, may block your way (Mystery Encounter, in about 1 run out of 8): a rant
    on Marx and Gramsci, a randomizer diatribe, a debate turning into a battle, or a coffee."""
    display_name = "Katrod Encounter"


class TrainerHints(DefaultOnToggle):
    """Key trainers (rival, Gym Leaders, Elite Four, Champion, evil team bosses and admins) give, once beaten,
    a hint about a progression item hidden in PokeRogue for another player, preferably on a floor above theirs."""
    display_name = "Trainer Hints"


@dataclass
class PokeRogueOptions(PerGameCommonOptions):
    goal: Goal
    core_goal: CoreGoal
    cell_goal: CellGoal
    extra_cells: ExtraCells
    location_mode: LocationMode
    dexsanity: Dexsanity
    dexsanity_exclude: DexsanityExclude
    trainersanity: Trainersanity
    trainer_pool: TrainerPool
    more_champions: MoreChampions
    game_length: GameLength
    blitz: Blitz
    floor_checks: FloorChecks
    shop_item_count: ShopItemCount
    shop_items_per_tier: ShopItemsPerTier
    shop_items_per_visit: ShopItemsPerVisit
    shop_cost_percent: ShopCostPercent
    starting_pokemon: StartingPokemon
    starting_pokemon_max_cost: StartingPokemonMaxCost
    start_with_map: StartWithMap
    start_with_floor_passes: StartWithFloorPasses
    pokemon_in_pool: PokemonInPool
    pokemon_pool_costs: PokemonPoolCosts
    bonus_item_copies: BonusItemCopies
    egg_filler_percent: EggFillerPercent
    effect_filler_percent: EffectFillerPercent
    trap_percent: TrapPercent
    death_link: DeathLink
    trainer_hints: TrainerHints
    fate_encounter: FateEncounter
    katrod_encounter: KatrodEncounter
    biome_passes: BiomePasses
    biome_pass_priority: BiomePassPriority
    biome_sanity: BiomeSanity
    starter_limit_items: StarterLimitItems
    starter_bonus_unlock: StarterBonusUnlock
    mono_generation: MonoGeneration
    generations: Generations
    mono_type: MonoType
    limited_support: LimitedSupport
    limited_catch: LimitedCatch
    hardcore: Hardcore
    moveset_randomizer: MovesetRandomizer
    ability_randomizer: AbilityRandomizer
    inverse_battle: InverseBattle
    flip_stat: FlipStat
    active_passives: ActivePassives
