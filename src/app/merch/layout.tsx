import { Suspense } from "react";
import { CartProvider, FloatingCart, MerchNav } from "@/components/merch/cart";
import { catalog } from "@/lib/repositories/commerce";
import { MerchPageLoading } from "./loading";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<MerchPageLoading />}>
      <MerchLayoutContent>{children}</MerchLayoutContent>
    </Suspense>
  );
}

async function MerchLayoutContent({ children }: { children: React.ReactNode }) {
  return (
    <CartProvider products={await catalog()}>
      <main id="upd-main" className="upd-main">
        <div className="p2-shell p2-merch">
          <MerchNav />
          {children}
        </div>
        <FloatingCart />
      </main>
    </CartProvider>
  );
}
