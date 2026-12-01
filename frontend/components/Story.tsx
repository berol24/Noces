"use client";

import { useWedding } from "@/components/wedding-context";
import { SectionHeading } from "@/components/art";
import { Reveal } from "@/components/Reveal";
import { filledPassages } from "@/lib/filled";
import { focusStyle } from "@/lib/photo";
import { personName } from "@/lib/text";
import { useLocale } from "@/lib/locale";

export function Story() {
  const wedding = useWedding();
  const { t } = useLocale();
  const invitation = wedding.invitation.trim() || wedding.invitationPhoto;
  const passages = filledPassages(wedding);
  const showStory = wedding.story.enabled && (passages.length > 0 || Boolean(wedding.story.closing.trim()));
  const showVerse = wedding.verse.enabled && Boolean(wedding.verse.text.trim() || wedding.verse.photo);
  if (!showStory && !showVerse && !invitation) return null;

  return (
    <section>
      {invitation ? (
        <Reveal from="left">
          <article className="text-band">
            {wedding.invitationPhoto ? (
              <span className="crop">
                <img src={wedding.invitationPhoto} alt="" style={focusStyle(wedding.invitationPhotoFocus)} />
              </span>
            ) : null}
            {wedding.invitation.trim() ? <p className="prose">{wedding.invitation}</p> : null}
          </article>
        </Reveal>
      ) : null}
      {showStory ? (
        <>
          <Reveal>
            <SectionHeading kicker={t("story")} />
          </Reveal>
          {passages.map((passage, index) => (
            <Reveal from={index % 2 ? "right" : "left"} key={`${passage.speaker}-${index}`}>
              <article className={passage.photo ? `text-row${index % 2 ? " flip" : ""}` : undefined}>
                {passage.photo ? (
                  <span className="crop">
                    <img src={passage.photo} alt="" style={focusStyle(passage.photoFocus)} />
                  </span>
                ) : null}
                <div>
                  <p className="speaker">{personName(passage.speaker, wedding)}</p>
                  {passage.quote ? <blockquote className="quote">« {passage.quote} »</blockquote> : null}
                  {passage.text ? <p className="prose">{passage.text}</p> : null}
                </div>
              </article>
            </Reveal>
          ))}
          {wedding.story.closing ? (
            <Reveal from="right">
              <p className="prose">{wedding.story.closing}</p>
            </Reveal>
          ) : null}
        </>
      ) : null}
      {showVerse ? (
        <Reveal from="left">
          <figure className={wedding.verse.photo ? "verse verse-split" : "verse"}>
            {wedding.verse.photo ? (
              <span className="crop">
                <img src={wedding.verse.photo} alt="" style={focusStyle(wedding.verse.photoFocus)} />
              </span>
            ) : null}
            <div>
              {wedding.verse.text ? <p>{wedding.verse.text}</p> : null}
              {wedding.verse.reference ? <cite>{wedding.verse.reference}</cite> : null}
            </div>
          </figure>
        </Reveal>
      ) : null}
    </section>
  );
}
