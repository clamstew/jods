type Product = {
  id: string;
  title: string;
  price: number;
};

class FakeDB {
  private products: Product[] = [];

  product = {
    findUnique: async ({ where }: { where: { id: string } }) => {
      return this.products.find((p) => p.id === where.id) || null;
    },

    create: async (data: { data: Product }) => {
      this.products.push(data.data);
      return data.data;
    },

    findMany: async () => {
      return this.products;
    },
  };

  // Add some initial data
  constructor() {
    this.products.push(
      { id: "1", title: "Product 1", price: 10 },
      { id: "2", title: "Product 2", price: 20 },
      { id: "3", title: "Product 3", price: 30 }
    );
  }
}

export const db = new FakeDB();

// What each user saved. The server does not keep store state between requests,
// so handlers save it here and loaders read it back.
const saved = new Map<string, unknown>();

// A real app would read a signed session cookie.
const userOf = (request: Request) =>
  /(?:^|;\s*)userId=([^;]+)/.exec(request.headers.get("Cookie") ?? "")?.[1];

/** One kind of record per user. Visitors without a user id have none. */
export const userRecord = <T>(kind: string) => ({
  get(request: Request): T | undefined {
    const user = userOf(request);
    return user ? (saved.get(`${kind}:${user}`) as T | undefined) : undefined;
  },
  set(request: Request, value: T): T {
    const user = userOf(request);
    if (!user) throw new Error("Sign in first");
    saved.set(`${kind}:${user}`, value);
    return value;
  },
});
