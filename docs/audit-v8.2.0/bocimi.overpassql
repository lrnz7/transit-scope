[out:json][timeout:180];
(
  way["highway"~"^(motorway|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|construction|proposed)$"](-6.98,106.73,-6.63,106.98);
  way["construction"~"^motorway"](-6.98,106.73,-6.63,106.98);
  way["proposed"~"^motorway"](-6.98,106.73,-6.63,106.98);
  way["toll"="yes"](-6.98,106.73,-6.63,106.98);
  way["name"~"Cibitung|Cilincing|Kosambi|Bocimi|Parungkuda|Tol.*Sukabumi",i](-6.98,106.73,-6.63,106.98);
  nwr["barrier"="toll_booth"](-6.98,106.73,-6.63,106.98);
  node["highway"="motorway_junction"](-6.98,106.73,-6.63,106.98);
)->.network;
node(w.network)->.junctions;
(.network; way(bn.junctions)["highway"];)->.roads;
(.roads; >;);
out meta;
