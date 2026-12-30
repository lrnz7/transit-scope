[out:json][timeout:180];
(
  way["highway"~"^(motorway|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|construction|proposed)$"](-6.31,106.91,-6.08,107.12);
  way["construction"~"^motorway"](-6.31,106.91,-6.08,107.12);
  way["proposed"~"^motorway"](-6.31,106.91,-6.08,107.12);
  way["toll"="yes"](-6.31,106.91,-6.08,107.12);
  way["name"~"Cibitung|Cilincing|Kosambi|Bocimi|Parungkuda|Tol.*Sukabumi",i](-6.31,106.91,-6.08,107.12);
  nwr["barrier"="toll_booth"](-6.31,106.91,-6.08,107.12);
  node["highway"="motorway_junction"](-6.31,106.91,-6.08,107.12);
)->.network;
node(w.network)->.junctions;
(.network; way(bn.junctions)["highway"];)->.roads;
(.roads; >;);
out meta;
