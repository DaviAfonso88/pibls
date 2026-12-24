import { LockIcon } from "lucide-react";
import { lazy } from "react";
import { FormPage, LazyForm } from "~/shared/layout/form-page";
import { PhotoHero } from "~/shared/layout/photo-hero";
import { photos } from "~/content/photos";
import { pageMeta } from "~/shared/seo/meta";
import { leadMessages } from "~/features/leads/messages";

const PrayerForm = lazy(() => import("~/features/leads/components/prayer-form"));

export function meta() {
  return pageMeta({
    title: "Pedido de oração",
    description:
      "Conte pelo que você quer que a Primeira Igreja Batista em Lagoa Santa ore. O pedido pode ser anônimo e só a equipe de oração o lê.",
    path: "/pedido-de-oracao",
  });
}

export default function PedidoDeOracao() {
  return (
    <>
      <PhotoHero
        title={leadMessages.prayerTitle}
        intro={leadMessages.prayerIntro}
        photo={photos.prayer}
        imgClassName="object-top"
      />
      <FormPage>
        <p className="m-0 flex items-start gap-3 rounded-xl border border-info-border bg-info p-4 text-info-foreground">
          <LockIcon aria-hidden="true" className="mt-0.5 size-[22px] flex-none" />
          <span>{leadMessages.prayerPrivacy}</span>
        </p>
        <LazyForm>
          <PrayerForm />
        </LazyForm>
      </FormPage>
    </>
  );
}
