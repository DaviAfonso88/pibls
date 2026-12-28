import { lazy } from "react";
import { FormPage, LazyForm } from "~/shared/layout/form-page";
import { PhotoHero } from "~/shared/layout/photo-hero";
import { photos } from "~/content/photos";
import { pageMeta } from "~/shared/seo/meta";
import { leadMessages } from "~/features/leads/messages";

const MemberForm = lazy(() => import("~/features/leads/components/member-form"));

export function meta() {
  return pageMeta({
    title: "Quero ser membro",
    description:
      "Quer ser membro da Primeira Igreja Batista em Lagoa Santa? Deixe seu contato e a liderança pastoral conversa com você.",
    path: "/quero-ser-membro",
  });
}

export default function QueroSerMembro() {
  return (
    <>
      <PhotoHero
        title={leadMessages.memberTitle}
        intro={leadMessages.memberIntro}
        photo={photos.supper}
        imgClassName="object-[50%_45%]"
      />
      <FormPage>
        <LazyForm>
          <MemberForm />
        </LazyForm>
      </FormPage>
    </>
  );
}
