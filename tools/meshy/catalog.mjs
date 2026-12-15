// Fixed identifiers also serve as in-game GLB names. No user-provided prompt or URL.
export const heroes = {
  dragon:
    'A powerful crimson fire dragon in flight, warm amber belly, gold dorsal spikes and ivory horns, two broad orange bat wings fully stretched horizontally to either side, four tucked legs, straight neck, long straight tail. Wings wider than body length.',
  dino: 'One forest green tyrannosaurus with golden eyes, ochre throat, dark dorsal stripes, large strong head, two small front arms, two powerful separated hind legs, weight balanced by a long straight tail. Neutral standing pose.',
  shark:
    'One sleek great white shark swimming horizontally. Slate blue back, ivory underside, distinct gills, tall dorsal fin, two extended pectoral fins and vertical crescent tail. Straight spine and centered snout, mouth closed.',
  island:
    'An adult island explorer, rolled-up ocean blue hiking shirt, khaki shorts, sturdy boots, compact dark blue backpack with orange bedroll. Relaxed standing pose with feet apart and arms slightly apart from torso, open hands.',
  pirate:
    'One complete compact wooden sailing brig afloat in isolation, dark walnut hull with fine golden trim and raised stern, cream canvas sails with red stripes billowing forward, masts, simple rigging, red pennant. No sea or crew.',
  kingdom:
    'A bearded adult medieval king, elegant golden crown, flowing crimson cape with white fur trim, royal blue tunic, gold brooch, brown boots. Relaxed standing pose with feet slightly apart and empty hands, cape clear of feet.',
  jeep: 'One original rugged vermilion red two-door off-road 4x4, black roof rack, tinted windscreens, amber running lights, four chunky treaded tires on ground, spare wheel mounted on rear door. Wheels straight. No logos.',
  eagle:
    'A bald eagle in soaring flight, white head and tail, golden curved beak, dark chocolate layered flight feathers. Both broad wings fully extended equally to either side, horizontal body, tucked feet, feathers spread at wing tips.',
  city: 'One adult urban rescue worker wearing a weathered orange jacket with reflective silver stripes, graphite trousers, boots, black daypack with a teal emergency light. Relaxed standing pose with legs apart, empty hands.',
  space:
    'A small original sleek space explorer craft with sharp ivory nose, red swept delta wings symmetrical left and right, raised sapphire canopy on top, twin cyan ion engines at rear. Flying horizontally. No exhaust trail.',
  west: 'A single mounted adult rancher in a brown wide-brim hat and blue denim shirt riding a chestnut horse with a black mane, brown Western saddle, reins. One cohesive mounted unit. Horse standing straight with four separated legs and a long tail, rider seated upright.',
  lion: 'One athletic adult African male lion, rich golden tawny coat, voluminous layered chestnut mane, velvet ears, amber eyes, symmetrical muzzle, long low tail with dark tuft. Natural standing pose, four separate legs and paws level.',
}
export const world = {
  fort: 'A compact medieval stone fortress, round towers with pointed sapphire roofs, central gatehouse, red banners. Single contiguous miniature building.',
  raptor:
    'One slender running dinosaur with rust orange skin, green markings, a small crest, two long hind legs, short forearms and long straight balancing tail. Neutral upright stance.',
  fish: 'One orange tropical reef fish with pearl stripes, turquoise fins and a forked tail. Straight swimming pose.',
  jelly:
    'A luminous magenta jellyfish with a rounded bell, peach spots and six thick flowing short tentacles hanging down.',
  logs: 'A small tied bundle of three stacked freshly cut oak logs, light exposed ends and coarse bark, hemp rope around the middle.',
  ore: 'Compact cluster of weathered grey rocks with chunky faceted silver ore protruding.',
  camp: 'A small campfire of stacked wood with a circular stone ring around glowing embers and sculpted amber flames. No smoke.',
  chest: 'One closed, ironbound walnut treasure chest with rounded lid, golden corner ornaments and brass lock.',
  dock: 'Small wooden port with a pier and a red roofed harbour office on stilts. No sea, no boats.',
  house: 'A compact rustic timber framed cottage, red tiled gable roof, warm window lights and a fieldstone chimney.',
  raider:
    'A fantasy medieval bandit in a rustic leather jerkin, dark grey boots and red hooded cloak. Standing upright, separate feet, open empty hands.',
  gate: 'A single wide open off-road rally checkpoint arch with two slim vertical posts, orange and white stripes, black horizontal crossbar. Empty open drive-through center, no bottom beam. Width twice its height.',
  nest: 'A round woven twig nest atop a short rugged rock pillar with two small fluffy eagle chicks peeking above the rim.',
  guest:
    'One adult city survivor wearing a bright turquoise hoodie, light utility trousers and sneakers. Standing relaxed, empty hands, legs apart.',
  ghoul:
    'One cartoonish shuffling zombie, moss green skin, violet torn jacket, sunken eyes and outstretched empty hands. No blood or gore.',
  station:
    'One orbital research station, silver modular central hub, dark blue solar arrays and a golden circular docking collar. Isolated in space.',
  asteroid: 'One irregular graphite meteorite with a cratered rocky surface, flecks of copper and silver.',
  mustang:
    'One wild cream mustang with a flowing caramel mane, four separated legs and hooves on the ground, black muzzle. Standing straight, no rider, no tack.',
  corral:
    'One rustic wooden horse corral with fence posts, an open front entrance and a red flag. Empty inside, no animals, no ground.',
  gazelle:
    'One agile African gazelle standing straight, tan fur, ivory belly, black side stripes, two slim curved horns and four separated slender legs.',
  lioness:
    'One adult African lioness, athletic tawny body, almond amber eyes, tail with a dark tip, no mane, standing naturally on four separate legs.',
  planet:
    'A miniature spherical ocean planet with intricate teal continents, deep blue seas and swirling white cloud patterns, thin golden equatorial ring.',
  hill: 'A low stepped outcrop of warm sandstone, broad flat slab on the summit and a few small tufts of dry golden grass.',
  plot: 'A tiny rectangular medieval construction site marked by low corner posts, a short fence on two sides, stacked timber and red pennant. Clear center.',
}
export const price = 15
export const catalog = { ...heroes, ...world }
export function spec(id) {
  if (!Object.hasOwn(catalog, id)) throw new Error('Unknown asset')
  return {
    prompt:
      catalog[id] +
      ' Stylized realistic 3D adventure game asset, detailed hand-painted materials, clear silhouette, anatomically correct, centered, upright and symmetrical. Entire subject only, no pedestal, landscape, lettering or backdrop.',
    ai_model: 'meshy-t2.5',
    target_polycount: Object.hasOwn(heroes, id) ? 12000 : 6000,
    should_texture: true,
    texture_model: 'meshy-7',
    texture_resolution: '2k',
    target_formats: ['glb'],
  }
}
