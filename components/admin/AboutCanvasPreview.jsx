"use client";

import PageRenderer from "@/components/builder/PageRenderer";

export default function AboutCanvasPreview({
  aboutData,
  viewport = "desktop",
  selectedId = null,
  selectedSectionId = null,
  selectedType = null,
  onSelect = () => {},
  onSelectSection = () => {},
  onUpdateSection = () => {},
  onUpdateElement = () => {},
  onDeleteElement = () => {},
  onDuplicateElement = () => {},
  onQuickAction = () => {},
  onUpdateAbout = () => {},
  sharedData = {},
}) {
  const sections = [...(aboutData?.sections || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const activeSelectedId = selectedId || selectedSectionId;

  const handleSelect = (type, id) => {
    onSelect?.(type, id);
    if (type === "section") onSelectSection?.(id);
  };

  if (!sections || sections.length === 0) {
    return (
      <div className="w-full min-h-[50vh] flex items-center justify-center p-8 text-center text-gray-400">
        <div className="p-8 border-2 border-dashed border-gray-200 dark:border-white/10 rounded-2xl max-w-md">
          <p className="font-semibold text-sm text-gray-700 dark:text-gray-300 mb-1">Esta página todavía no tiene secciones configuradas.</p>
          <p className="text-xs text-gray-400">Usa el panel de la izquierda para añadir o activar secciones.</p>
        </div>
      </div>
    );
  }

  const handleSectionUpdate = (sectionId, updates) => {
    onUpdateSection?.(sectionId, updates);
    if (typeof onUpdateAbout === "function") {
      const currentSections = aboutData?.sections || [];
      const updated = currentSections.map((sec) =>
        sec.id === sectionId ? { ...sec, ...updates } : sec
      );
      onUpdateAbout({ ...aboutData, sections: updated });
    }
  };

  return (
    <div className="w-full min-h-screen bg-transparent text-inherit">
      <PageRenderer
        pageData={{ ...aboutData, sections }}
        sharedData={sharedData}
        mode="edit"
        viewport={viewport}
        selectedId={activeSelectedId}
        selectedType={selectedType}
        onSelect={handleSelect}
        onUpdateSection={handleSectionUpdate}
        onUpdateElement={onUpdateElement}
        onDeleteElement={onDeleteElement}
        onDuplicateElement={onDuplicateElement}
        onQuickAction={onQuickAction}
      />
    </div>
  );
}
