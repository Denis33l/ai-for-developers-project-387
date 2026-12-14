import { Link } from "react-router";

import { Button } from "@/components/ui/button";

type PageStubProps = {
  title: string;
  description: string;
};

export function PageStub({ title, description }: PageStubProps) {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6 py-12">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <div>
        <Button asChild variant="outline">
          <Link to="/">На главную</Link>
        </Button>
      </div>
    </main>
  );
}
