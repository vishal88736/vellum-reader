import { useEffect } from "react";
import { colors } from "@akshara/tokens";
import { SafeAreaView } from "react-native-safe-area-context";
import { VoiceStage } from "@/components/audio/VoiceStage";
import { SAMPLE_BLOCKS, SAMPLE_DOCUMENTS, fetchDocumentBlocks } from "@/lib/api";
import { useAksharaStore } from "@/lib/store";
import { useRouter } from "expo-router";

export default function AudioTabScreen() {
  const router = useRouter();
  const documents = useAksharaStore((s) => s.documents);
  const activeDocId = useAksharaStore((s) => s.activeDocId);
  const blocksByDoc = useAksharaStore((s) => s.blocksByDoc);
  const setDocumentBlocks = useAksharaStore((s) => s.setDocumentBlocks);
  const setActiveBlockId = useAksharaStore((s) => s.setActiveBlockId);

  const activeDoc =
    documents.find((d) => d.id === activeDocId) ??
    SAMPLE_DOCUMENTS.find((d) => d.id === activeDocId) ??
    documents[0] ??
    SAMPLE_DOCUMENTS[0]!;
  const blocks = blocksByDoc[activeDoc.id] ?? SAMPLE_BLOCKS[activeDoc.id] ?? [];

  useEffect(() => {
    if (blocksByDoc[activeDoc.id]) return;
    let alive = true;
    fetchDocumentBlocks(activeDoc.id)
      .then((items) => {
        if (alive && items.length > 0) setDocumentBlocks(activeDoc.id, items);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [activeDoc.id, blocksByDoc, setDocumentBlocks]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.parchment }}>
      <VoiceStage
        documentId={activeDoc.id}
        documentTitle={activeDoc.title}
        chapterIndex={blocks[0]?.chapter_index ?? 0}
        blocks={blocks}
        onCiteBlock={(blockId) => {
          setActiveBlockId(blockId);
          router.push(`/doc/${activeDoc.id}?mode=read`);
        }}
      />
    </SafeAreaView>
  );
}
