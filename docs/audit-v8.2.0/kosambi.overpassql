[out:json][timeout:180];
(
  way["highway"~"^(motorway|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|construction|proposed)$"](-6.10,106.66,-6.04,106.73);
  way["construction"~"^motorway"](-6.10,106.66,-6.04,106.73);
  way["proposed"~"^motorway"](-6.10,106.66,-6.04,106.73);
  way["toll"="yes"](-6.10,106.66,-6.04,106.73);
  way["name"~"Cibitung|Cilincing|Kosambi|Bocimi|Parungkuda|Tol.*Sukabumi",i](-6.10,106.66,-6.04,106.73);
  nwr["barrier"="toll_booth"](-6.10,106.66,-6.04,106.73);
  node["highway"="motorway_junction"](-6.10,106.66,-6.04,106.73);
  node(id:7946410271,12254426164,13962275667,12254426168); way(id:1088413163,1285757077);
)->.network;
node(w.network)->.junctions;
(.network; way(bn.junctions)["highway"];)->.roads;
(.roads; >;);
out meta;
