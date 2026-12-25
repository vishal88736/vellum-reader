import { NextResponse } from "next/server";
import { saveDocument } from "@/lib/db";
import { ClassifyUploadLLMOutputSchema, type DocumentRecord } from "@/lib/schemas";
import {
  generatePanelArtwork,
  isSarvamLive,
  sarvamDetectLanguage,
  sarvamDocAiParse,
  sarvamStructuredJson,
} from "@/lib/sarvam";

/**
 * Unified Upload Anything pipeline:
 * File (PDF/JPG/PNG/DOCX/TXT/MD/EPUB) or pasted text
 * -> Optional Doc AI (`sarvam-vision`) parse
 * -> `/text-lid` language detection
 * -> `sarvam-105b` auto-classify + keyFacts + journeyNode
 * -> Persisted into SQLite
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const pastedText = String(form.get("pastedText") || "").trim();
    const customTitle = String(form.get("title") || "").trim();
    const file = form.get("file");

    let extractedText = pastedText;
    let docAiJobId: string | null = null;
    let filename = customTitle || "Uploaded Reading";

    if (file instanceof File && file.size > 0) {
      filename = customTitle || file.name.replace(/\.[^.]+$/, "");
      const isTextLike =
        file.type.startsWith("text/") || /\.(txt|md|markdown)$/i.test(file.name);

      if (isTextLike) {
        extractedText = await file.text();
      } else if (isSarvamLive()) {
        try {
          const parsed = await sarvamDocAiParse({
            file,
            filename: file.name,
            outputFormat: "md",
          });
          docAiJobId = parsed.jobId;
          if (!extractedText) {
            extractedText = `Document parsed via Sarvam Vision (${parsed.status}, job ${parsed.jobId}). ${
              parsed.downloadUrl ? "Structured Markdown archive is ready." : ""
            }`;
          }
        } catch (err) {
          console.warn("Doc AI fallback:", err instanceof Error ? err.message : err);
        }
      }

      if (!extractedText) {
        extractedText = `Imported "${file.name}" (${Math.max(1, Math.round(file.size / 1024))} KB). Configure SARVAM_API_KEY to run full Sarvam Vision OCR & structure extraction on PDFs, scans, and EPUBs.`;
      }
    }

    if (!extractedText) {
      return NextResponse.json({ error: "Please attach a file or paste text to import." }, { status: 400 });
    }

    // Heuristic classification fallback + optional live `/text-lid` & `sarvam-105b`
    const hasDevanagari = /[\u0900-\u097F]/.test(extractedText);
    const hasTamil = /[\u0B80-\u0BFF]/.test(extractedText);
    const hasBengali = /[\u0980-\u09FF]/.test(extractedText);

    let detectedLanguage = hasTamil ? "ta-IN" : hasBengali ? "bn-IN" : hasDevanagari ? "hi-IN" : "en-IN";
    let contentType: DocumentRecord["contentType"] =
      hasDevanagari && /॥|।/.test(extractedText)
        ? "sanskrit_classic"
        : hasTamil || hasBengali
        ? "regional_classic"
        : /abstract|methodology|doi|et al|theorem/i.test(extractedText)
        ? "research_paper"
        : "nonfiction";
    let title = filename;
    let author = "Imported Source";
    let summary = extractedText.slice(0, 220).replace(/\s+/g, " ");
    let keyFacts = [
      {
        id: "u-f1",
        statement: `Core idea of ${filename}: ${summary.slice(0, 120)}`,
        muddledVersion: `I thought ${filename} was about an unrelated topic altogether.`,
      },
    ];
    let journeyNode: DocumentRecord["chapters"][0]["journeyNode"] = {
      locationName: title.slice(0, 24),
      coreIdea: summary.slice(0, 68),
      stampIcon: contentType === "research_paper" ? "microchip" : "lamp",
      summaryBullets: [summary.slice(0, 110), "Auto-indexed for translation, comic panels, and recall."],
      status: "unlocked",
    };
    let keyterms = [title];
    let usedLive = false;

    if (isSarvamLive()) {
      try {
        detectedLanguage = await sarvamDetectLanguage(extractedText);
        const cls = await sarvamStructuredJson({
          schema: ClassifyUploadLLMOutputSchema,
          systemPrompt:
            "Analyze the uploaded text snippet and classify it. Return JSON: { contentType: 'sanskrit_classic'|'regional_classic'|'fiction'|'nonfiction'|'research_paper', detectedLanguage, title, author, summary, keyFacts: [{id, statement, muddledVersion}], journeyNode: {locationName, coreIdea, stampIcon, summaryBullets, keyQuote}, keyterms: [] }.",
          userPrompt: `Filename/title hint: ${filename}\nText:\n${extractedText.slice(0, 3500)}`,
        });
        contentType = cls.contentType;
        detectedLanguage = cls.detectedLanguage || detectedLanguage;
        title = customTitle || cls.title || filename;
        author = cls.author || author;
        summary = cls.summary || summary;
        keyFacts = cls.keyFacts;
        journeyNode = {
          ...cls.journeyNode,
          summaryBullets: cls.journeyNode.summaryBullets ?? [],
          status: "unlocked",
        };
        keyterms = cls.keyterms;
        usedLive = true;
      } catch (err) {
        console.warn("Upload classify fallback:", err instanceof Error ? err.message : err);
      }
    }

    const panelPrompt = `Editorial storybook gouache illustration representing "${journeyNode.coreIdea}", warm cream and forest teal palette, NO text, NO letters, NO speech bubbles`;
    const externalImg = await generatePanelArtwork(panelPrompt);

    const id = `upload-${Date.now()}`;
    const doc: DocumentRecord = {
      id,
      title,
      author,
      sourceLanguage: detectedLanguage,
      contentType,
      shelfLabel:
        contentType === "research_paper"
          ? "Uploaded Paper"
          : contentType === "sanskrit_classic"
          ? "Sanskrit Upload"
          : contentType === "regional_classic"
          ? "Regional Upload"
          : "Imported Book",
      coverArtKey: contentType === "research_paper" ? "aiStamp" : "meghadutaCloud",
      coverUrl: externalImg || undefined,
      subtitle: summary.slice(0, 68),
      dateLabel: "Just imported",
      createdAt: new Date().toISOString(),
      bookmarked: true,
      chapters: [
        {
          id: `${id}-ch1`,
          index: 1,
          title: "Opening Excerpt",
          originalText: extractedText.slice(0, 4000),
          translations: {
            "en-IN": {
              formal: summary,
              conversational: summary,
            },
          },
          glossary: [],
          keyFacts,
          journeyNode,
          comicPanels: [
            {
              panelIndex: 0,
              artKey: contentType === "research_paper" ? "aiDiscovery" : "meghadutaCloud",
              imageUrl: externalImg || (contentType === "research_paper" ? "/art/ai-discovery.jpg" : "svg:meghadutaCloud"),
              visualPrompt: panelPrompt,
              overlays: {
                "en-IN": {
                  caption: summary.slice(0, 140),
                  bubbles: [{ speaker: "Reader Guide", text: journeyNode.coreIdea, position: "tl" }],
                },
              },
            },
          ],
          masteryScore: 0.55,
          nextReviewAt: new Date().toISOString(),
          keyterms,
          characterName: "Guide Narrator",
          characterRole: "Imported Chapter Companion",
        },
      ],
    };

    saveDocument(doc);
    return NextResponse.json({
      document: doc,
      docAiJobId,
      source: usedLive ? "sarvam-vision + sarvam-105b" : "local-parser",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Upload failed" }, { status: 400 });
  }
}
