-- Logic helpers (used as "$function|argument" in the location rules)
-- The floor rules are plain item rules in the location files ("pass:3"); the biome and shop rules need code,
-- since they depend on the slot options (biome_passes, shop settings).

-- Defaults of the apworld options (replaced by slot_data when connected)
DEFAULT_SETTINGS = {
    location_mode = 0,   -- 0 floors, 1 biome_floors, 2 both
    shop_count = 70,
    shop_per_tier = 10,
    shop_per_visit = 1,
    biome_passes = false,
    end_pass = false,    -- biome_passes: end_only
    blitz = false,
    floor_checks = 1,
    dexsanity = 0,       -- 0 false, 1 starters, 2 all
    trainersanity = false,
    more_champions = false,
}

-- Species ids with a Dexsanity check (dexsanity_species of slot_data); nil when not connected: every Pokemon of the
-- mode is shown then
DEX_LIST = nil

-- Trainer types with a Trainersanity check (trainersanity_trainers of slot_data); nil when not connected: every one
TRAINER_LIST = nil

local function count(code)
    return Tracker:ProviderCountForCode(code)
end

local function set_count(code, value)
    local obj = Tracker:FindObjectForCode(code)
    if obj then
        obj.AcquiredCount = value
    end
end

local function set_toggle(code, value)
    local obj = Tracker:FindObjectForCode(code)
    if obj then
        obj.Active = value and true or false
    end
end

-- settings: table with the keys of DEFAULT_SETTINGS
function set_settings(settings)
    local mode = Tracker:FindObjectForCode("location_mode")
    if mode then
        mode.CurrentStage = settings.location_mode
    end
    set_toggle("biome_passes", settings.biome_passes)
    set_toggle("end_pass_option", settings.end_pass)
    set_toggle("blitz", settings.blitz)
    set_count("floor_checks", settings.floor_checks)
    local dex = Tracker:FindObjectForCode("dexsanity")
    if dex then
        dex.CurrentStage = settings.dexsanity
    end
    set_toggle("trainersanity", settings.trainersanity)
    set_toggle("more_champions", settings.more_champions)
    set_count("shop_count", settings.shop_count)
    set_count("shop_per_tier", settings.shop_per_tier)
    set_count("shop_per_visit", settings.shop_per_visit)
end

function set_default_settings()
    set_settings(DEFAULT_SETTINGS)
end

-- Blitz option and floor checks -------------------------------------------------------------------------------

local function is_blitz()
    return count("blitz") > 0
end

-- Last floor of the run: 200, or 100 with the Blitz option
local function final_wave()
    return is_blitz() and BLITZ_FINAL_WAVE or FINAL_WAVE
end

-- Blocks of 10 floors of the run (20, or 10 with the Blitz option)
local function block_count()
    return final_wave() // GATE_INTERVAL
end

-- The block (0-based) of floors exists in this run
function block_exists(block)
    return tonumber(block) < block_count()
end

-- "Floor N Bonus" checks exist (floor_checks: 2)
function floor_bonus()
    return count("floor_checks") >= 2
end

-- Not a Blitz run (the last floor of a Blitz run has no check)
function not_blitz()
    return not is_blitz()
end

-- The End is forced on the last block: one Floor Pass per block before it, and the End Pass with
-- biome_passes: end_only
function end_reachable()
    return count("pass") >= block_count() - 1 and (count("end_pass_option") == 0 or count("end_pass") > 0)
end

-- The block (0-based) of floors can be reached: one Floor Pass per block before it (the End: see end_reachable)
function block_reachable(block)
    block = tonumber(block)
    if block >= block_count() - 1 then
        return end_reachable()
    end
    return count("pass") >= block
end

-- Biome floors ------------------------------------------------------------------------------------------------

local function has_biome_pass(biome_id)
    local code = BIOME_PASS_CODES[biome_id]
    return code ~= nil and count(code) > 0
end

local function biome_passes_enabled()
    return count("biome_passes") > 0
end

-- Links between the biomes with Biome Sanity (nil: the usual ones, BIOME_LINKS)
local shuffled_links = nil

-- Biome Sanity: biome_map of slot_data, a list of { place, biome } for the biomes moved to another place of the biome
-- map. A biome has the links of its place, towards the biomes of the linked places, like in the apworld
function set_biome_map(biome_map)
    shuffled_links = nil
    if type(biome_map) ~= "table" or #biome_map == 0 then
        return
    end
    local moved = {}
    for _, entry in ipairs(biome_map) do
        moved[tonumber(entry[1])] = tonumber(entry[2])
    end
    shuffled_links = {}
    for place, links in pairs(BIOME_LINKS) do
        local result = {}
        for _, link in ipairs(links) do
            table.insert(result, moved[link] or link)
        end
        shuffled_links[moved[place] or place] = result
    end
end

-- Biomes the player can go to after the biome, with their Biome Pass if the option needs it. Same as next_biomes()
-- in the apworld: without the Map, the next biome is random when there are several links, so none is in logic
local function next_biomes(biome, has_map)
    local links = (shuffled_links or BIOME_LINKS)[biome] or {}
    local result = {}
    if has_map or #links == 1 then
        for _, link in ipairs(links) do
            if link ~= END_BIOME and (not biome_passes_enabled() or has_biome_pass(link)) then
                table.insert(result, link)
            end
        end
    end
    return result
end

local function has_map()
    return count("map") > 0
end

-- Same as can_reach_biome() in the apworld: the biome changes after each floor multiple of 10 (block k needs
-- k Floor Passes), only towards biomes whose Biome Pass was received (with the biome_passes option).
-- with_map: whether the player holds the Map; true tells what can come up by chance
function can_reach_biome(target, with_map)
    local max_depth = math.min(count("pass"), block_count() - 2)
    local seen = { [TOWN_BIOME] = true }
    local frontier = { TOWN_BIOME }
    for _ = 1, max_depth do
        if seen[target] then
            return true
        end
        local next_frontier = {}
        for _, biome in ipairs(frontier) do
            for _, link in ipairs(next_biomes(biome, with_map)) do
                if not seen[link] then
                    seen[link] = true
                    table.insert(next_frontier, link)
                end
            end
        end
        if #next_frontier == 0 then
            break
        end
        frontier = next_frontier
    end
    return seen[target] == true
end

-- Fly Ticket (with the Map): the biomes already visited are offered when the biome changes. With 2 Floor Passes,
-- a run reaches floor 30 (Town, then two biomes), so a biome 2 steps away gets visited; the next run flies to it
-- from the Town and visits the biomes after it, and so on: with enough runs, every biome with a path from the Town
-- can be reached (with biome_passes: through unlocked biomes only). The apworld ignores this (out of logic only).
local function fly_reachable(biome_id)
    if count("fly_ticket") == 0 or count("map") == 0 or count("pass") < 2 then
        return false
    end
    local seen = { [TOWN_BIOME] = true }
    local frontier = { TOWN_BIOME }
    while #frontier > 0 do
        local next_frontier = {}
        for _, biome in ipairs(frontier) do
            for _, link in ipairs(next_biomes(biome, true)) do
                if not seen[link] then
                    seen[link] = true
                    table.insert(next_frontier, link)
                end
            end
        end
        frontier = next_frontier
    end
    return seen[biome_id] == true
end

-- In logic: the rule of the apworld (Floor Passes, Map after the first biomes, and the Biome Passes of a path from
-- the Town with biome_passes: true)
function biome_in_logic(biome_id)
    return can_reach_biome(tonumber(biome_id), has_map())
end

-- Also out of logic: by chance without the Map, or with the Fly Ticket. With the biome_passes option, a biome without
-- a path of Biome Passes cannot come up at all
function biome_reachable(biome_id)
    biome_id = tonumber(biome_id)
    return can_reach_biome(biome_id, true) or fly_reachable(biome_id)
end

-- Dexsanity -------------------------------------------------------------------------------------------------

local function dexsanity_mode()
    local dex = Tracker:FindObjectForCode("dexsanity")
    return dex and dex.CurrentStage or 0
end

function dexsanity_on()
    return dexsanity_mode() > 0
end

local function in_dex_list(species_id)
    return DEX_LIST == nil or DEX_LIST[tonumber(species_id)] == true
end

-- The Pokemon is in the slot's list, with dexsanity: all
function dex_all(species_id)
    return dexsanity_mode() == 2 and in_dex_list(species_id)
end

-- The starter is in the slot's list, with dexsanity: starters
function dex_starter(species_id)
    return dexsanity_mode() == 1 and in_dex_list(species_id)
end

-- Same as the Dexsanity rule of the apworld: a biome where the Pokemon is met can be reached, or the End (its
-- first floor offers any Pokemon not obtained yet)
function dex_box_in_logic(biome_id)
    if end_reachable() then
        return true
    end
    if biome_id == "any" then
        return false
    end
    return biome_in_logic(biome_id)
end

-- Also out of logic, see biome_reachable
function dex_box_reachable(biome_id)
    return dex_box_in_logic(biome_id) or (biome_id ~= "any" and biome_reachable(biome_id))
end

-- Trainersanity ---------------------------------------------------------------------------------------------

function trainer_in_list(trainer_type)
    return TRAINER_LIST == nil or TRAINER_LIST[tonumber(trainer_type)] == true
end

-- Same as get_leader_blocks() in the apworld: blocks (0-based) where a Gym Leader can be met, neither the first one
-- (the Town) nor the last one (the End)
local function is_leader_block(block)
    if block < 1 or block > block_count() - 2 then
        return false
    end
    if count("more_champions") > 0 then
        return true
    end
    for wave = block * GATE_INTERVAL + 1, (block + 1) * GATE_INTERVAL do
        if is_blitz() then
            for _, gym_wave in ipairs(BLITZ_GYM_WAVES) do
                if wave == gym_wave then
                    return true
                end
            end
        elseif wave % 30 == 0 or wave % 30 == 20 then
            return true
        end
    end
    return false
end

-- Same as get_leader_biomes() in the apworld: the biome has to be reached exactly in one of those blocks, so every
-- path is followed, one biome per block
local function leader_reachable(target, with_map)
    local current = { [TOWN_BIOME] = true }
    for block = 0, math.min(count("pass"), block_count() - 2) do
        if current[target] and is_leader_block(block) then
            return true
        end
        local next_current = {}
        for biome in pairs(current) do
            for _, link in ipairs(next_biomes(biome, with_map)) do
                next_current[link] = true
            end
        end
        current = next_current
    end
    return false
end

-- "leader_biome" or "class_biome": a Gym Leader or a trainer class of the biome can be met (rule of the apworld)
function trainer_in_logic(arg)
    local kind, biome_id = string.match(arg, "^(%a+)_(%d+)$")
    biome_id = tonumber(biome_id)
    if kind == "leader" then
        return leader_reachable(biome_id, has_map())
    end
    return biome_in_logic(biome_id)
end

-- Also out of logic: by chance without the Map, or with the Fly Ticket
function trainer_reachable(arg)
    local kind, biome_id = string.match(arg, "^(%a+)_(%d+)$")
    biome_id = tonumber(biome_id)
    if kind == "leader" then
        return leader_reachable(biome_id, true) or fly_reachable(biome_id)
    end
    return biome_reachable(biome_id)
end

-- The Elite Four and the Champion are on the block before the End
function league_reachable()
    return count("pass") >= block_count() - 2
end

-- Shop items ---------------------------------------------------------------------------------------------------
-- Same rule as the apworld: the items are unlocked by batches of shop_items_per_tier each time the regular shop
-- gets new items (all at once with 0). Each shop offers only the first shop_items_per_visit items not bought yet,
-- but bought items stay bought from one run to the next, so every item of a tier can be bought (over several runs
-- if needed) as soon as the tier's first floor can be reached.

-- Tier (0-based) of the regular shop that unlocks the shop item
local function shop_tier(index)
    local per_tier = count("shop_per_tier")
    if per_tier <= 0 then
        return 0
    end
    return (index - 1) // per_tier
end

-- The shop item exists in this seed (shop_item_count from slot_data is already limited to 7 tiers)
function shop_exists(index)
    index = tonumber(index)
    return index <= count("shop_count") and shop_tier(index) < #SHOP_TIER_WAVES
end

-- "tier_index": the shop item exists and belongs to this tier with the slot's shop_items_per_tier
function shop_in_tier(arg)
    local tier, index = string.match(arg, "^(%d+)_(%d+)$")
    tier, index = tonumber(tier), tonumber(index)
    return shop_exists(index) and shop_tier(index) == tier
end

-- At least one shop item belongs to the tier
function shop_tier_exists(tier)
    tier = tonumber(tier)
    local per_tier = count("shop_per_tier")
    if per_tier <= 0 then
        return tier == 0 and shop_exists(1)
    end
    return shop_exists(tier * per_tier + 1)
end

-- Enough Floor Passes to reach the first floor of the item's tier
function shop_reachable(index)
    index = tonumber(index)
    if not shop_exists(index) then
        return false
    end
    local tier_waves = is_blitz() and BLITZ_SHOP_TIER_WAVES or SHOP_TIER_WAVES
    local first_wave = tier_waves[shop_tier(index) + 1]
    return count("pass") >= (first_wave - 1) // GATE_INTERVAL
end
