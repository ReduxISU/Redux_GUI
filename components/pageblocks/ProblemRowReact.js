/**
 * ProblemRowReact.js
 *
 * This component does the real grunt work of the ProblemRow component. It uses passed in props to style and provide default text for its objects,
 * uses and updates the global state for the problem and problem instance, and has a variety of listeners and API calls.
 *
 * Essentialy, this is the brains of the ProblemRowReact.js component and deals with the GUI's Problem "Row"
 * @author Alex Diviney
 */

import React, { useContext, useEffect, useState } from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import {
  Download as DownloadIcon,
  DragIndicator as DragIndicatorIcon,
  Folder as FolderIcon,
} from "@mui/icons-material";
import { Box, Button, IconButton, Stack, TextField } from "@mui/material";
import ProblemInstanceParser from "../../Tools/ProblemInstanceParser";
import {
  COMPLEXITY_CLASS_ORDER,
  complexityClassLabel,
} from "../hooks/ProblemFilters/complexityClassOrder";
import { problemTypeLabel } from "../hooks/ProblemFilters/problemTypeOrder";
import { problemVariantLabel } from "../hooks/ProblemFilters/tagLabels";
import { tagListOrUnclassified, UNCLASSIFIED } from "../hooks/ProblemFilters/tagLists";
import { useProblemFilters } from "../hooks/ProblemFilters/useProblemFilters";
import { useProblemIndex } from "../hooks/ProblemFilters/useProblemIndex";
import { useProblemInfo } from "../hooks/ProblemProvider";
import { useWhenChanged } from "../hooks/useWhenChanged";
import { useThemeMode } from "../ThemeModeContext";
import { surfaceColors, textColors } from "../theme";
import PopoverTooltipClick from "../widgets/PopoverTooltipClick";
import ProblemFilterMenu from "../widgets/ProblemFilterMenu";
import ProblemSection from "../widgets/ProblemSection";
import SearchBarExtensible from "../widgets/SearchBarExtensible";

const ACCORDION_FORM_ONE = { placeHolder: "Select problem" };
const ACCORDION_FORM_TWO = { placeHolder: "default instance" };
var CARD = { cardBodyText: "Instance", cardHeaderText: "Problem", problemInstance: "" };
const TOOLTIP = {
  header: "Problem Information",
  info: "Choose a problem to see information about it",
  credit: "",
};
const THEME = { colors: { grey: "#424242", orange: "#d4441c" } };
const DEFAULT_INSTANCE_PARSED = {
  test: true,
  input: "No Input, Default String",
  regex: "There is no regex string for this problem, parsing is likely not enabled",
  type: "No input, default string",
  exampleStr: "",
};

// Sort order for the dropdown's options -- see complexityClassOrder.js for the
// reasoning. Note SearchBarExtensible's groupOrder lookup resolves a value not in
// this list to sort index -1, i.e. the *top*, not the bottom -- so every declared
// value must be in COMPLEXITY_CLASS_ORDER, not just the ones currently in use, or a
// future problem taking on an unlisted class would jump above P.

/**
 *  Creates an accordion that has a nested autocomplete search bar, as well as an editable problem instance textbox
 */
export default function ProblemRowReact({
  url,
  problemName,
  setProblemName,
  problemNameMap,
  problemInstance,
  setProblemInstance,
  restoreId,
  dragHandleProps,
}) {
  const { mode } = useThemeMode();
  const surface = surfaceColors(mode);
  const text = textColors(mode);

  const problemInfo = useProblemInfo(url, problemName);
  const { problemIndex, reductionGraph, problemVariantOrder } = useProblemIndex(url);
  const {
    selectedComplexityClasses,
    setSelectedComplexityClasses,
    selectedProblemTypes,
    setSelectedProblemTypes,
    selectedProblemVariants,
    setSelectedProblemVariants,
    filteredProblems,
    clearFilters,
  } = useProblemFilters(problemIndex, reductionGraph);
  // problemIndex is fetched independently of problemNameMap (a separate hook
  // chain); intersect so a momentary population lag between the two can't put
  // an unlabeled option in the dropdown.
  const filteredProblemOptions = filteredProblems.filter((name) => problemNameMap.has(name));
  const [problemLocalInstance, setProblemLocalInstance] = useState("");
  const [instanceParsed, setInstanceParsed] = useState(DEFAULT_INSTANCE_PARSED);
  const [seconds, setSeconds] = useState(1);
  const [timerIsActive, setTimerActive] = useState(false);

  function openFileDialog() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".txt";

    input.onchange = function (event) {
      const file = event.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = function (e) {
          const content = e.target.result;
          setProblemLocalInstance(content);
          handleChangeInstance({ target: { value: content } }); // Trigger handleChangeInstance
        };
        reader.readAsText(file);
      }
    };

    input.click();
  }
  async function handleDownload() {
    const blob = new Blob([problemLocalInstance], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "query";

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  //Updates state on problemName changing.
  useEffect(() => {
    let timer = null;
    if (timerIsActive) {
      timer = setInterval(() => {
        setSeconds(seconds + 1);
        if (seconds % 2 === 0) {
          const cleanedInstance = problemLocalInstance.replaceAll(" ", "");
          if (!cleanedInstance == "") {
            //Dont try to parse an empty string because it will fail and we dont want textbox to be red on empty input
            const parser = new ProblemInstanceParser();
            const parsedOutput = parser.parse(problemName, cleanedInstance);
            setInstanceParsed(parsedOutput);
            if (parsedOutput.test === true) {
              setProblemInstance(cleanedInstance);
            }
          }
          setTimerActive(false);
          setSeconds(1);
        }
      }, 1000);
    } else {
      clearInterval(timer);
    }
    // clearing interval
    return () => clearInterval(timer);
  });

  // A new problem arrives with its default instance already set by useProblem; the text field
  // follows it, and so it does when a shared link is restored (restoreId), even for the same
  // problem. Typing goes the other way, so this is keyed on those, not on the instance.
  useWhenChanged([problemName, restoreId], () => setProblemLocalInstance(problemInstance));

  //Local state that handles problem instance change without triggering mass refreshing.
  const handleChangeInstance = (event) => {
    setProblemLocalInstance(event.target.value);
    if (!timerIsActive) {
      setTimerActive(true);
    }
  };

  const tip = problemName
    ? {
        header: problemInfo.problemName ?? "",
        // It makes description clean
        info: problemInfo.problemDefinition ?? "",
        input: problemInfo.inputDescription ?? "",
        output: problemInfo.outputDescription ?? "",
        classification: [
          {
            label: "Complexity class",
            value: complexityClassLabel(problemInfo.complexityClass || "Unclassified"),
          },
          {
            label: "Problem type",
            value: tagListOrUnclassified(problemInfo, "problemTypes", "problemType")
              .map(problemTypeLabel)
              .join(", "),
          },
          {
            label: "Decision / Optimization",
            value: tagListOrUnclassified(problemInfo, "problemVariants")
              .map(problemVariantLabel)
              .join(", "),
          },
        ],
        // Source shown on its own line here
        source:
          problemInfo.source ||
          (Array.isArray(problemInfo.citations) ? problemInfo.citations.join("; ") : "") ||
          "",
        // Contributors
        credit:
          Array.isArray(problemInfo.contributors) && problemInfo.contributors.length
            ? problemInfo.contributors.join(", ")
            : "",
        //  Popover builds Wikipedia URL
        componentLink: problemInfo.problemLink || "",
        sourceLink: problemInfo.sourceLink || "",
        // Credit for the default instance; absent from the API when a problem doesn't declare it
        instanceSource: problemInfo.instanceSource || "",
        sourceFile: problemInfo.sourceFile || "",
      }
    : TOOLTIP;

  return (
    <ProblemSection defaultCollapsed={false}>
      <ProblemSection.Header title={CARD.cardHeaderText}>
        <SearchBarExtensible
          data-tour-id="problem-picker"
          placeholder={ACCORDION_FORM_ONE.placeHolder}
          selected={problemName}
          onSelect={setProblemName}
          options={filteredProblemOptions}
          optionsMap={problemNameMap}
          groupBy={(key) => problemIndex.get(key)?.complexityClass || "Unclassified"}
          groupOrder={COMPLEXITY_CLASS_ORDER}
          hideSelectedTagsWhileTyping
          optionTag={(key) => [
            {
              label: complexityClassLabel(problemIndex.get(key)?.complexityClass || "Unclassified"),
              kind: "complexityClass",
            },
            // Every problem type and variant the problem declares (#409); an
            // "Unclassified" variant (an API without problemVariants) adds no tag.
            ...(problemIndex.get(key)?.problemTypes ?? [UNCLASSIFIED]).map((type) => ({
              label: problemTypeLabel(type),
              kind: "problemType",
            })),
            ...(problemIndex.get(key)?.problemVariants ?? [])
              .filter((variant) => variant !== UNCLASSIFIED)
              .map((variant) => ({ label: problemVariantLabel(variant), kind: "problemVariant" })),
          ]}
          optionSearchText={(key) => {
            const tags = problemIndex.get(key);
            if (!tags) return "";
            const problemTypes = (tags.problemTypes ?? []).join(" ");
            const problemVariants = (tags.problemVariants ?? []).join(" ");
            const solverTypes = tags.solverTypes ? [...tags.solverTypes].join(" ") : "";
            return `${complexityClassLabel(tags.complexityClass || "Unclassified")} ${problemTypes} ${problemVariants} ${solverTypes}`;
          }}
          extenderButtons={(input) => [
            {
              label: `Add new problem "${input}"`,
              href: `${url}ProblemTemplate/?problemName=${input}`,
            },
          ]}
        />{" "}
        <ProblemFilterMenu
          problemIndex={problemIndex}
          selectedComplexityClasses={selectedComplexityClasses}
          setSelectedComplexityClasses={setSelectedComplexityClasses}
          selectedProblemTypes={selectedProblemTypes}
          setSelectedProblemTypes={setSelectedProblemTypes}
          problemVariantOrder={problemVariantOrder}
          selectedProblemVariants={selectedProblemVariants}
          setSelectedProblemVariants={setSelectedProblemVariants}
          clearFilters={clearFilters}
        />{" "}
        <PopoverTooltipClick toolTip={tip} />
        {dragHandleProps && (
          <IconButton
            {...dragHandleProps.attributes}
            {...dragHandleProps.listeners}
            size="small"
            title="Drag to reorder"
            sx={{
              cursor: "grab",
              color: text.body,
              backgroundColor: surface.surfaceAlt,
              "&:hover": { backgroundColor: surface.surfaceAltHover },
              mr: 1,
            }}
          >
            <DragIndicatorIcon />
          </IconButton>
        )}
      </ProblemSection.Header>

      <ProblemSection.Body>
        <Stack direction="row" gap={1}>
          <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", flex: 1 }}>
            {CARD.cardBodyText}
          </Box>
          {/* <FormControl as="textarea" value={problemLocalInstance} onChange={handleChangeInstance} ></FormControl> *FORM CONTROL 2 (dropdown) */}
          <TextField
            data-tour-id="instance-input"
            error={!instanceParsed.test}
            id="outlined-error"
            label={!instanceParsed.test ? "Incorrect Format" : "Problem Instance"}
            sx={{ width: "100%" }}
            value={problemLocalInstance}
            onChange={handleChangeInstance}
            helperText={
              !instanceParsed.test ? "Problem failed? Try: " + instanceParsed.exampleStr : ""
            } // Only displays the "Incorrect format" stuff when the input is activly wrong
            className="hide-scrollbar"
            multiline
            maxRows={5}
          ></TextField>
          <div style={{ display: "flex", flexDirection: "row", gap: "8px" }}>
            <Button
              size="large"
              color="white"
              style={{ backgroundColor: THEME.colors.grey }}
              onClick={openFileDialog}
              className="fixed-button"
            >
              <FolderIcon />
            </Button>
            <Button
              size="large"
              color="white"
              style={{ backgroundColor: THEME.colors.grey }}
              onClick={handleDownload}
              className="fixed-button"
            >
              <DownloadIcon />
            </Button>
          </div>
        </Stack>
      </ProblemSection.Body>
    </ProblemSection>
  );
}
