"use client";

import { useState } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  GripVertical,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  Box,
  Layers,
  Component,
  Sparkles,
  Code,
} from "lucide-react";

// Sortable item wrapper for Sections
function SortableSectionItem({
  section,
  index,
  isSelected,
  onSelect,
  onToggleVisibility,
  onDuplicate,
  onDelete,
  onRename,
  children,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: section.id });

  const [isEditingName, setIsEditingName] = useState(false);
  const [nameVal, setNameVal] = useState(section.name || section.type);
  const [isExpanded, setIsExpanded] = useState(true);

  const isComplex =
    section.type === "interactive-complex" ||
    section.isComplex ||
    section.type === "interactive_about";

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const isHidden =
    section.visible === false ||
    (section.visibility?.desktop === false && section.visibility?.mobile === false) ||
    section.visibility?.active === false ||
    (section.responsive?.hideOnDesktop === true && section.responsive?.hideOnMobile === true);

  return (
    <div ref={setNodeRef} style={style} className="space-y-1">
      <div
        onClick={() => onSelect("section", section.id)}
        className={`group flex items-center justify-between p-2 rounded-lg text-xs font-medium transition-all cursor-pointer select-none ${
          isSelected
            ? "bg-slate-900 text-white shadow-xs"
            : "hover:bg-gray-100 text-gray-800 border border-transparent"
        } ${isHidden ? "opacity-50" : ""}`}
      >
        <div className="flex items-center gap-1.5 overflow-hidden">
          {/* Drag Handle */}
          <span
            {...attributes}
            {...listeners}
            className={`cursor-grab p-0.5 ${isSelected ? "text-gray-400 hover:text-white" : "text-gray-400 hover:text-black"}`}
            title="Arrastrar para reordenar"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </span>

          {/* Expand / Collapse toggle or Complex Sparkle */}
          {isComplex ? (
            <span
              className={`w-4 h-4 flex items-center justify-center shrink-0 ${
                isSelected ? "text-emerald-400" : "text-emerald-500"
              }`}
              title="Componente Interactivo Especializado"
            >
              <Sparkles className="w-3.5 h-3.5" />
            </span>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded(!isExpanded);
              }}
              className={`w-4 h-4 flex items-center justify-center ${
                isSelected ? "text-gray-300 hover:text-white" : "text-gray-400 hover:text-black"
              }`}
            >
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          )}

          {/* Section Name / Inline Rename */}
          {isEditingName ? (
            <input
              type="text"
              autoFocus
              value={nameVal}
              onChange={(e) => setNameVal(e.target.value)}
              onBlur={() => {
                setIsEditingName(false);
                onRename(section.id, nameVal);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setIsEditingName(false);
                  onRename(section.id, nameVal);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border rounded px-1.5 py-0.5 text-xs w-32 text-black focus:outline-blue-500"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                setIsEditingName(true);
              }}
              className="truncate font-semibold flex items-center gap-1.5"
              title="Doble clic para renombrar"
            >
              {!isComplex && <Layers className="w-3 h-3 opacity-70 shrink-0" />}
              <span>{section.name || section.type}</span>
              {isComplex && (
                <span className="text-[9px] font-mono tracking-widest px-1 py-0.2 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 shrink-0">
                  INTERACTIVE
                </span>
              )}
            </span>
          )}
        </div>

        {/* Action icons */}
        <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100">
          <button
            type="button"
            title={isHidden ? "Mostrar Sección" : "Ocultar Sección"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisibility(section.id);
            }}
            className={`p-1 rounded transition-colors ${isSelected ? "hover:bg-slate-800 text-gray-300" : "hover:bg-gray-200 text-gray-500"}`}
          >
            {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            title="Duplicar Sección"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate(section.id);
            }}
            className={`p-1 rounded transition-colors ${isSelected ? "hover:bg-slate-800 text-gray-300" : "hover:bg-gray-200 text-gray-500"}`}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Eliminar Sección"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(section.id);
            }}
            className={`p-1 rounded transition-colors ${isSelected ? "hover:bg-red-900 text-red-400" : "hover:bg-red-50 text-red-500"}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Children containers and elements */}
      {isExpanded && !isComplex && children}
      {isExpanded && isComplex && (
        <div className="pl-4 ml-2 border-l border-emerald-500/30 py-1 pr-2">
          <div className="px-2 py-1 rounded bg-emerald-950/10 border border-emerald-500/15 text-[10px] text-emerald-600 dark:text-emerald-400 font-mono flex items-center gap-1.5">
            <Sparkles className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
            <span className="truncate">Experiencia ({section.variant || 'experience-orbit'}) protegida</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LayersTree({
  sections = [],
  selectedId,
  onSelect,
  onReorderSections,
  onToggleVisibility,
  onDuplicateSection,
  onDeleteSection,
  onRenameSection,
  onDuplicateElement,
  onDeleteElement,
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
      const oldIndex = sections.findIndex((s) => s.id === active.id);
      const newIndex = sections.findIndex((s) => s.id === over?.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        onReorderSections(arrayMove(sections, oldIndex, newIndex));
      }
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between pb-2 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
        <span>Árbol de Capas</span>
        <span>{sections.length} secciones</span>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-1">
            {sections.map((section, idx) => (
              <SortableSectionItem
                key={section.id}
                section={section}
                index={idx}
                isSelected={selectedId === section.id}
                onSelect={onSelect}
                onToggleVisibility={onToggleVisibility}
                onDuplicate={onDuplicateSection}
                onDelete={onDeleteSection}
                onRename={onRenameSection}
              >
                {/* Containers & Elements list */}
                <div className="pl-4 ml-2 border-l border-gray-200 space-y-1 py-1">
                  {section.containers?.map((container) => (
                    <div key={container.id} className="space-y-1">
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect("container", container.id);
                        }}
                        className={`flex items-center justify-between py-1 px-2 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                          selectedId === container.id
                            ? "bg-indigo-50 text-indigo-900 border border-indigo-200 font-semibold"
                            : "text-gray-500 hover:bg-gray-100"
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Box className="w-3 h-3 text-gray-400" />
                          <span>{container.layout || "container"}</span>
                        </span>
                      </div>

                      {/* Elements inside container */}
                      <div className="pl-3 ml-2 border-l border-gray-100 space-y-0.5">
                        {container.elements?.map((el) => {
                          const isElSelected = selectedId === el.id;
                          return (
                            <div
                              key={el.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelect("element", el.id);
                              }}
                              className={`group flex items-center justify-between py-1 px-2 rounded text-xs cursor-pointer transition-colors ${
                                isElSelected
                                  ? "bg-blue-50 text-blue-900 font-semibold border border-blue-200"
                                  : "text-gray-600 hover:bg-gray-100"
                              } ${el.visibility?.active === false ? "opacity-40" : ""}`}
                            >
                              <span className="truncate flex items-center gap-1.5">
                                {(el.type === "complex" || el.category === "complex") ? (
                                  <>
                                    <Code className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                                    <span className="truncate">{el.name || el.content?.title || el.complexType || "Elemento Complejo"}</span>
                                    <span className="text-[9px] font-mono tracking-wider px-1 py-0.2 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 shrink-0 ml-1">
                                      COMPLEJO
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Component className="w-2.5 h-2.5 text-blue-500 shrink-0" />
                                    <span>{el.content?.text || el.content?.placeholder || (el.type === "search" ? "Buscador" : el.content?.number || el.type)}</span>
                                  </>
                                )}
                              </span>

                              <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1">
                                <button
                                  type="button"
                                  title="Duplicar Elemento"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDuplicateElement(el.id);
                                  }}
                                  className="text-gray-400 hover:text-black p-0.5"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  title="Eliminar Elemento"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteElement(el.id);
                                  }}
                                  className="text-red-400 hover:text-red-600 p-0.5"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </SortableSectionItem>
            ))}

            {sections.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-6">Página vacía</p>
            )}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
