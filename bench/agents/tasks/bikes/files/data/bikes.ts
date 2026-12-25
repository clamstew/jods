export type Bike = {
  id: string;
  name: string;
  type: "City" | "Road" | "Mountain" | "Children";
  size: "S" | "M" | "L";
  /** In dollars. */
  price: number;
  description: string;
};

/** All bikes of the shop, the newest first. */
export const bikes: Bike[] = [
  { id: "b22", name: "Grey Heron", type: "City", size: "M", price: 240, description: "Seven gears and a basket. The brakes are new." },
  { id: "b21", name: "Fast Fox", type: "Road", size: "L", price: 890, description: "Very light. One owner, always kept inside." },
  { id: "b20", name: "Little Frog", type: "Children", size: "S", price: 60, description: "For the first rides, with training wheels." },
  { id: "b19", name: "Mud Badger", type: "Mountain", size: "M", price: 520, description: "Good tires, and a few scratches on the frame." },
  { id: "b18", name: "Old Swan", type: "City", size: "L", price: 120, description: "Heavy, but it runs. Three gears." },
  { id: "b17", name: "Blue Heron", type: "City", size: "S", price: 310, description: "Low frame, easy to get on. Eight gears." },
  { id: "b16", name: "Night Owl", type: "City", size: "M", price: 450, description: "The strongest lights in the shop." },
  { id: "b15", name: "Red Kite", type: "Road", size: "M", price: 640, description: "New chain and new pedals." },
  { id: "b14", name: "Rock Goat", type: "Mountain", size: "L", price: 980, description: "Full suspension, serviced this spring." },
  { id: "b13", name: "Lunch Break", type: "City", size: "M", price: 180, description: "Folds up and fits under a desk." },
  { id: "b12", name: "Small Otter", type: "Children", size: "M", price: 110, description: "For children from about nine years." },
  { id: "b11", name: "Quick Hare", type: "Road", size: "S", price: 450, description: "A light frame for small riders." },
  { id: "b10", name: "Brown Bear", type: "Mountain", size: "L", price: 300, description: "Strong and simple. The saddle is worn." },
  { id: "b9", name: "Post Pigeon", type: "City", size: "L", price: 260, description: "Was used for letters. Large rack in front." },
  { id: "b8", name: "Silver Eel", type: "Road", size: "M", price: 990, description: "Carbon frame, the best one we have." },
  { id: "b7", name: "Tiny Wren", type: "Children", size: "S", price: 45, description: "Two years old, painted by hand." },
  { id: "b6", name: "Green Finch", type: "City", size: "S", price: 210, description: "Five gears and a bell that everyone hears." },
  { id: "b5", name: "Snow Lynx", type: "Mountain", size: "M", price: 710, description: "With wide tires for the winter." },
  { id: "b4", name: "Market Mule", type: "City", size: "L", price: 390, description: "Carries two crates of apples." },
  { id: "b3", name: "Long Stork", type: "Road", size: "L", price: 380, description: "For tall riders. The tape is new." },
  { id: "b2", name: "Hill Mouse", type: "Mountain", size: "S", price: 290, description: "Easy gears for steep hills." },
  { id: "b1", name: "First Love", type: "City", size: "M", price: 95, description: "Older than the shop. Still rides well." },
];
