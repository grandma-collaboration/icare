import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Chip, Tooltip } from "@mui/material";
import { getContrastColor } from "../ObjectTags";
import { useGetTagOptionsQuery } from "../../ducks/objectTags";
import { useGetTaxonomiesQuery } from "../../ducks/taxonomies";

interface DynamicTagDisplayProps {
  source: {
    tags?: {
      id: number;
      name: string;
      objtagoption_id?: number;
      groups?: { id: number }[];
    }[];
    classifications?: {
      id: number;
      classification: string;
      probability: number;
      taxonomy_id: number;
      modified: string;
    }[];
  };
}

interface GrandmaChip {
  id: string;
  name: string;
  chipClass: "confirmed" | "rejected" | "not_confirmed" | "go" | "stop";
  priority: number;
}

const tagChipSx = { height: 20, fontSize: "0.7rem", fontWeight: 500 };

// GRANDMA classification/observation chip colors.
const grandmaChipSx: Record<GrandmaChip["chipClass"], object> = {
  confirmed: { backgroundColor: "#03c04a", color: "white" },
  rejected: { backgroundColor: "#ff0000", color: "white" },
  not_confirmed: { backgroundColor: "#e0e0e0", color: "black" },
  go: { backgroundColor: "#03c04a", color: "white" },
  stop: { backgroundColor: "#ff0000", color: "white" },
};

const confirmed_classes = [
  "Kilonova",
  "GRB",
  "GW Counterpart",
  "GW Candidate",
  "Supernova",
];
const rejected_classes = [
  "Not Kilonova",
  "Not GRB",
  "Not GW Counterpart",
  "Not GW Candidate",
  "Not Supernova",
];

const DynamicTagDisplay = ({ source }: DynamicTagDisplayProps) => {
  const [visibleTagsCount, setVisibleTagsCount] = useState(2);
  const [containerWidth, setContainerWidth] = useState(0);
  const containerRef = useRef<any>(null);
  const measureRef = useRef<any>(null);

  const { data: tagOptions = [] } = useGetTagOptionsQuery();
  const { data: taxonomyList = [] } = useGetTaxonomiesQuery();

  const grandmaClassifications = useMemo<GrandmaChip[]>(() => {
    const classifications = source.classifications;
    if (!Array.isArray(classifications) || classifications.length === 0) {
      return [];
    }
    const statusTaxonomy = taxonomyList?.find(
      (t: any) => t.name === "Grandma Campaign Source Classification",
    );
    const obsTaxonomy = taxonomyList?.find(
      (t: any) => t.name === "Grandma Campaign Source Observation",
    );
    const sorted = [...classifications]
      .filter((c) => c && c.probability > 0)
      .sort((a, b) => (a.modified < b.modified ? 1 : -1));
    if (sorted.length === 0) return [];

    const out: GrandmaChip[] = [];

    if (statusTaxonomy) {
      const latest = sorted.find((c) => c.taxonomy_id === statusTaxonomy.id);
      if (latest?.classification) {
        let chipClass: GrandmaChip["chipClass"] = "not_confirmed";
        if (rejected_classes.includes(latest.classification)) {
          chipClass = "rejected";
        } else if (confirmed_classes.includes(latest.classification)) {
          chipClass = "confirmed";
        }
        out.push({
          id: `status_${latest.id}`,
          name: latest.classification,
          chipClass,
          priority: 1,
        });
      }
    }

    if (obsTaxonomy) {
      const latest = sorted.find((c) => c.taxonomy_id === obsTaxonomy.id);
      if (latest?.classification) {
        let chipClass: GrandmaChip["chipClass"] | null = null;
        if (
          latest.classification === "GO GRANDMA" ||
          latest.classification === "GO GRANDMA (HIGH PRIORITY)"
        ) {
          chipClass = "go";
        } else if (latest.classification === "STOP GRANDMA") {
          chipClass = "stop";
        }
        if (chipClass) {
          out.push({
            id: `obs_${latest.id}`,
            name: latest.classification,
            chipClass,
            priority: 2,
          });
        }
      }
    }

    return out;
  }, [source.classifications, taxonomyList]);

  const measureTextWidth = (text: string) => {
    if (!measureRef.current) return 0;

    const tempElement = document.createElement("span");
    tempElement.style.visibility = "hidden";
    tempElement.style.position = "absolute";
    tempElement.style.whiteSpace = "nowrap";
    tempElement.style.fontSize = "0.7rem";
    tempElement.style.fontFamily = window.getComputedStyle(
      measureRef.current,
    ).fontFamily;
    tempElement.style.padding = "0 8px";
    tempElement.textContent = text;

    document.body.appendChild(tempElement);
    const width = tempElement.offsetWidth + 4;
    document.body.removeChild(tempElement);

    return width;
  };

  const calculateVisibleTags = () => {
    const totalCount =
      grandmaClassifications.length + (source.tags?.length || 0);
    if (totalCount === 0 || !containerRef.current) {
      return totalCount;
    }

    const availableWidth = containerRef.current.offsetWidth;
    let totalWidth = 0;
    let visibleCount = 0;

    const names: string[] = [
      ...grandmaClassifications.map((c) => c.name),
      ...(source.tags || []).map((t) => t.name),
    ];

    for (let i = 0; i < names.length; i++) {
      const tagWidth = measureTextWidth(names[i]!);
      const remainingTags = names.length - i;
      const needsPlusChip = remainingTags > 1;
      const plusChipWidth = needsPlusChip
        ? measureTextWidth(`+${remainingTags - 1}`)
        : 0;

      if (totalWidth + tagWidth + plusChipWidth <= availableWidth) {
        totalWidth += tagWidth;
        visibleCount++;
      } else {
        break;
      }
    }

    return Math.max(1, Math.min(visibleCount, names.length));
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const newWidth = entry.contentRect.width;
        if (newWidth !== containerWidth) {
          setContainerWidth(newWidth);
        }
      }
    });

    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
    };
  }, [containerWidth]);

  useEffect(() => {
    if (containerWidth > 0) {
      setVisibleTagsCount(calculateVisibleTags());
    }
  }, [containerWidth, source.tags, grandmaClassifications]);

  useEffect(() => {
    if (containerRef.current && containerWidth === 0) {
      setContainerWidth(containerRef.current.offsetWidth);
    }
  }, []);

  type RenderTag =
    | { kind: "grandma"; chip: GrandmaChip }
    | {
        kind: "tag";
        tag: NonNullable<DynamicTagDisplayProps["source"]["tags"]>[number];
      };

  const allTags: RenderTag[] = [
    ...grandmaClassifications.map(
      (chip): RenderTag => ({ kind: "grandma", chip }),
    ),
    ...(source.tags || []).map((tag): RenderTag => ({ kind: "tag", tag })),
  ];

  if (allTags.length === 0) return null;

  const hasMoreTags = allTags.length > visibleTagsCount;
  const visibleTags = allTags.slice(0, visibleTagsCount);
  const hiddenTags = allTags.slice(visibleTagsCount);

  const renderChip = (rt: RenderTag, key: string) => {
    if (rt.kind === "grandma") {
      return (
        <Chip
          key={key}
          label={rt.chip.name}
          size="small"
          variant="filled"
          sx={{ ...tagChipSx, ...grandmaChipSx[rt.chip.chipClass] }}
        />
      );
    }
    const tagOption = tagOptions.find(
      (option: any) => option.id === rt.tag.objtagoption_id,
    );
    const color = tagOption?.color || "#dddfe2";
    return (
      <Chip
        key={key}
        label={rt.tag.name}
        size="small"
        variant="filled"
        sx={{
          ...tagChipSx,
          backgroundColor: color,
          color: getContrastColor(color),
        }}
      />
    );
  };

  return (
    <Box
      ref={containerRef}
      sx={{
        display: "flex",
        flexWrap: "wrap",
        gap: 0.5,
        width: "100%",
      }}
    >
      <Box
        component="span"
        ref={measureRef}
        sx={{ visibility: "hidden", position: "absolute" }}
      />

      {visibleTags.map((rt, i) =>
        renderChip(
          rt,
          rt.kind === "grandma" ? rt.chip.id : `tag_${rt.tag.id}_${i}`,
        ),
      )}

      {hasMoreTags && (
        <Tooltip
          title={
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, py: 0.5 }}>
              {hiddenTags.map((rt, i) =>
                renderChip(
                  rt,
                  rt.kind === "grandma"
                    ? `hidden_${rt.chip.id}`
                    : `hidden_tag_${rt.tag.id}_${i}`,
                ),
              )}
            </Box>
          }
        >
          <Chip
            key="more-tags"
            label={`+${hiddenTags.length}`}
            size="small"
            variant="outlined"
            sx={tagChipSx}
          />
        </Tooltip>
      )}
    </Box>
  );
};

export default DynamicTagDisplay;
