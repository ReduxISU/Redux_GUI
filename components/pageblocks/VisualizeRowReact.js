/**
 * VisualizeRowReact.js
 *
 * Handles visualization row UI, step controls, switches,
 * and async loading of visualization data.
 */

import React, { useEffect, useState } from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import {
  DragIndicator as DragIndicatorIcon,
  FastForward,
  FastRewind,
  SkipNext,
  SkipPrevious,
} from "@mui/icons-material";
import RefreshIcon from "@mui/icons-material/Refresh";
import { Button, FormControlLabel, IconButton, Switch, TextField, Tooltip } from "@mui/material";
import Link from "next/link"; // <-- IMPORTANT for Quantum button
import { tagList } from "../hooks/ProblemFilters/tagLists";
import { useVisualizationInfo } from "../hooks/ProblemProvider";
import { useWhenChanged } from "../hooks/useWhenChanged";
import {
  requestProblemGenericInstance,
  requestReducedInstance,
  requestReductionVisualization,
  requestSolvedInstance,
  requestVisualization,
  userFacingError,
} from "../redux";
import { useThemeMode } from "../ThemeModeContext";
import { surfaceColors, textColors } from "../theme";
import { isRenderable } from "../Visualization/svgs/renderability";
import { visualizationTypeCategory } from "../Visualization/svgs/visualizationCategories";
import PopoverTooltipClick from "../widgets/PopoverTooltipClick";
import ProblemSection from "../widgets/ProblemSection";
import SearchBarExtensible from "../widgets/SearchBarExtensible";
import VisualizationLogic from "../widgets/VisualizationLogic";

const CARD = { cardBodyText: "DEFAULT BODY", cardHeaderText: "Visualize" };
const SWITCHES = {
  switch1: "Highlight solution",
  switch2: "Highlight gadgets",
  switch3: "Show reduction",
};
const ACCORDION_FORM_ONE = { placeHolder: "Select visualization" };
const TOOLTIP = {
  header: "Visualization Information",
  info: "Choose a visualization to see info about it",
};

/** The deduped display categories for a list of visualizationType wire values, in
 * order -- GraphD3 and GraphLaTeX both read "Graph", once (visualizationCategories.js). */
function visualizationCategoryLabels(types) {
  return [...new Set(types.map(visualizationTypeCategory))];
}

export default function VisualizeRowReact({
  url,
  problemInfo,
  problemInstance,
  problemName,
  problemNameMap,
  chosenReduceTo,
  chosenReductionType,
  reductionNameMap,
  reducedInstance,
  reductionVisualization,
  reductionVisualizationError,
  reductionOptionsError,
  noReductions,
  chosenSolver,
  defaultSolverMap,
  chosenVisualization,
  VisualizationNameMap,
  setChosenVisualization,
  VisualizationOptions,
  defaultVisualizationMap,
  visualizationTypeMap,
  visualizationListStatus,
  visualizationListError,
  visualizationTagMap,
  held,
  releaseHold,
  dragHandleProps,
}) {
  const { mode } = useThemeMode();
  const surface = surfaceColors(mode);
  const text = textColors(mode);

  const [visualizationInfo, visualizationInfoStatus, visualizationInfoError] = useVisualizationInfo(
    url,
    chosenVisualization,
  );

  const unrenderableOptions = (VisualizationOptions || []).filter(
    (option) => !isRenderable(visualizationTypeMap?.get(option)),
  );
  const hasRenderableOption = (VisualizationOptions || []).some(
    (option) => !unrenderableOptions.includes(option),
  );
  const noRenderableOptions = (VisualizationOptions || []).length > 0 && !hasRenderableOption;

  const defaultSat3VisualizationArr = [
    ["x1", "!x2", "x3"],
    ["!x1", "x3", "x1"],
    ["x2", "!x3", "x1"],
  ];

  const defaultSat3SolutionArr = ["x1"];

  const defaultCLIQUEVisualizationArr = [
    { name: "x1", cluster: "0" },
    { name: "!x2", cluster: "0" },
    { name: "x3", cluster: "0" },
    { name: "!x1", cluster: "1" },
    { name: "x3", cluster: "1" },
    { name: "x1", cluster: "1" },
    { name: "x2", cluster: "2" },
    { name: "!x3", cluster: "2" },
    { name: "x1", cluster: "2" },
  ];

  const [showGadgets, setShowGadgets] = useState(false);
  const [showReduction, setShowReduction] = useState(false);
  const disableSolution = !problemName;
  const disableReduction = !chosenReductionType;

  const [problemVisualizationData, setProblemVisualizationData] = useState(
    defaultSat3VisualizationArr,
  );
  const [reducedVisualizationData, setReducedVisualizationData] = useState(
    defaultCLIQUEVisualizationArr,
  );
  // Picture frames for the current choices; null while they are loading. The *Error values say
  // what went wrong when the request for them failed ({ message, hint, detail }, see
  // userFacingError), and are null otherwise.
  const [problemData, setProblemData] = useState(null);
  const [problemDataError, setProblemDataError] = useState(null);
  const [problemReductionData, setProblemReductionData] = useState(null);
  const [reductionDataError, setReductionDataError] = useState(null);
  const [svgIsLoading, setSvgIsLoading] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  const instanceReady = !!(problemInstance && problemName);
  const isDisabled = showGadgets || showReduction;
  const totalSteps = problemData?.length ?? 0;
  const showSolution = currentStep === totalSteps - 1 && totalSteps > 1;
  const currentProblemData = problemData?.[currentStep] ?? null;
  const currentReductionData = problemReductionData?.[currentStep] ?? null;

  useWhenChanged([problemName, problemInstance, chosenVisualization, chosenSolver], () => {
    setProblemData(null);
    setProblemDataError(null);
    setCurrentStep(0);
  });

  // Visualization selection (stored choice / renderable default / first renderable option /
  // explicit empty state) is fully resolved inside useChosenVisualization -- see
  // components/hooks/ProblemProvider/Visualization.js. Do not add a fallback-pick effect here:
  // calling setChosenVisualization from this component marks the pick as "user selected" and
  // permanently blocks the hook's own default resolution for that problem.

  // fetch solution when instance or solver changes, since it's needed for some visualizations and reductions.
  // undefined while solving, false if the solve failed (solveError then says why, as
  // { message, hint, detail }).
  const [solution, setSolution] = useState(undefined);
  const [solveError, setSolveError] = useState(null);

  useWhenChanged([problemInstance, chosenSolver], () => {
    setSolution(undefined);
    setSolveError(null);
  });

  // None of the fetches below run while a just-restored shared view is held (useProblemProvider):
  // opening a link must not start a solve or a drawing by itself.
  useEffect(() => {
    if (held || !problemInstance || !chosenSolver) return;
    let ignore = false;
    // Stops a wait to ask a busy server again once this answer is no longer wanted.
    const stale = new AbortController();

    const fetchSolvedInstance = async () => {
      let error = null;
      try {
        const solved = await requestSolvedInstance(
          url,
          chosenSolver,
          problemInstance,
          (...failure) => {
            error = userFacingError(...failure);
          },
          stale.signal,
        );
        if (ignore) return;
        setSolution(solved || false);
        // A falsy answer can't be told apart from a failure here, so it counts as one.
        if (!solved) setSolveError(error ?? userFacingError("The solver sent back no solution."));
      } catch (err) {
        console.error("Failed to solve instance:", err);
        if (!ignore) {
          setSolution(false);
          setSolveError(userFacingError(String(err?.message ?? err)));
        }
      }
    };

    fetchSolvedInstance();

    return () => {
      ignore = true;
      stale.abort();
    };
  }, [held, problemInstance, chosenSolver, url]);

  // The reduction picture belongs to one problem, instance, reduction and solution; drop it as
  // soon as any of them changes so the old one is never shown.
  useWhenChanged([showReduction, problemInstance, chosenReductionType, solution], () => {
    setProblemReductionData(null);
    setReductionDataError(null);
  });

  // Fetch reduction visualization
  useEffect(() => {
    if (held || !chosenReductionType || !problemInstance || !showReduction || !solution) return;
    let ignore = false;
    const stale = new AbortController();

    const fetch = async () => {
      let error = null;
      try {
        const data = await requestReductionVisualization(
          url,
          chosenReductionType,
          solution,
          problemInstance,
          (...failure) => {
            error = userFacingError(...failure);
          },
          stale.signal,
        );
        if (ignore) return;
        // undefined means the request failed; [] is an answer with nothing to draw.
        setProblemReductionData(data ?? []);
        setReductionDataError(data === undefined ? (error ?? userFacingError("No answer.")) : null);
      } catch (err) {
        console.error("Failed to load reduction visualization:", err);
        if (!ignore) {
          setProblemReductionData([]);
          setReductionDataError(userFacingError(String(err?.message ?? err)));
        }
      }
    };

    fetch();

    return () => {
      ignore = true;
      stale.abort();
    };
  }, [held, showReduction, problemInstance, solution, chosenReductionType, url]);

  // Fetch main visualization data
  useEffect(() => {
    if (held || !instanceReady || !chosenVisualization) return;

    let alive = true;
    const stale = new AbortController();

    const fetch = async () => {
      let error = null;
      try {
        const data = await requestVisualization(
          url,
          chosenVisualization,
          problemInstance,
          (...failure) => {
            error = userFacingError(...failure);
          },
          stale.signal,
          chosenSolver,
        );

        if (!alive) return;

        let processedData = data ? [...data] : [];

        // In reduction mode, only show the first and last frames to highlight the delta
        if (showReduction && processedData.length > 1) {
          processedData = [processedData[0], processedData[processedData.length - 1]];
        }

        setProblemData(processedData);
        // undefined means the request failed; [] is an answer with nothing to draw.
        setProblemDataError(data === undefined ? (error ?? userFacingError("No answer.")) : null);
        setCurrentStep(0);
      } catch (err) {
        console.error(err);
        if (alive) {
          setProblemData([]);
          setProblemDataError(userFacingError(String(err?.message ?? err)));
        }
      }
    };

    fetch();

    return () => {
      alive = false;
      stale.abort();
    };
  }, [
    held,
    instanceReady,
    chosenVisualization,
    problemInstance,
    showReduction,
    url,
    problemName,
    chosenSolver,
  ]);

  // Fetch SAT3
  useEffect(() => {
    if (held || problemName !== "SAT3") return;

    const fetchSAT3 = async () => {
      try {
        const clauses = await requestProblemGenericInstance(url, problemName, problemInstance);
        if (clauses) setProblemVisualizationData(clauses.clauses);

        if (chosenReductionType) {
          const reduced = await requestReducedInstance(url, chosenReductionType, problemInstance);
          if (reduced) setReducedVisualizationData(reduced.reductionTo.clusterNodes);
        }
      } catch (err) {
        console.error("SAT3 fetch failed:", err);
      }
    };

    fetchSAT3();
  }, [held, problemInstance, problemName, chosenReductionType, url]);

  useWhenChanged([problemName, chosenReduceTo], () => setShowGadgets(false));

  // A problem with nothing to reduce turns "Show reduction" off. The reduction type is empty
  // while a new problem's or target's options load, so that alone is not a reason to turn it off.
  useWhenChanged([noReductions], () => {
    if (noReductions) {
      setShowReduction(false);
      setShowGadgets(false);
    }
  });

  // What each side of the picture pane shows: "loading" until the picture and everything it needs
  // arrive, "failed" when a request for any of them failed, "missing" when the answer had nothing
  // to draw, "ready" to draw it, and "none" when there is nothing to show (no problem or instance
  // chosen, or "Show reduction" off). A failure carries { step, detail }: which request failed and
  // for which problem, visualization or reduction, and what went wrong (HTTP status and server
  // error text, no answer, ...). Failed picture and solve requests also carry the
  // { message, hint } to show the user (userFacingError).
  const pictureStatus = (frames, frame) =>
    frames === null ? "loading" : !frame || Object.keys(frame).length === 0 ? "missing" : "ready";
  const niceName = (name) => problemNameMap?.get(name) ?? name;
  const pictureFor = `problem ${niceName(problemName)}, visualization ${chosenVisualization}`;
  const reductionFor = `problem ${niceName(problemName)}, reduction ${
    chosenReductionType || "(not chosen)"
  } to ${niceName(chosenReduceTo) || "(no target)"}`;

  let problemStatus = "none";
  let problemFailure = null;
  if (!instanceReady) {
    problemStatus = "none";
  } else if (!chosenVisualization) {
    // No picture picked yet: the problem's list of pictures is still loading, failed, or has
    // nothing this interface can pick.
    problemStatus = visualizationListStatus === "ready" ? "missing" : visualizationListStatus;
    if (visualizationListError) {
      problemFailure = {
        step: `${visualizationListError.step} failed for problem ${niceName(problemName)}.`,
        detail: visualizationListError.detail,
      };
    }
  } else if (visualizationInfoStatus === "loading") {
    problemStatus = "loading";
  } else if (visualizationInfoStatus === "failed") {
    problemStatus = "failed";
    problemFailure = {
      step: `Picture type (info) request failed for ${pictureFor}.`,
      detail: visualizationInfoError,
    };
  } else if (problemDataError) {
    problemStatus = "failed";
    problemFailure = {
      step: `Picture request failed for ${pictureFor}.`,
      ...problemDataError,
    };
  } else {
    problemStatus = pictureStatus(problemData, currentProblemData);
  }

  let reductionStatus = "none";
  let reductionFailure = null;
  if (!showReduction) {
    reductionStatus = "none";
  } else if (reductionOptionsError) {
    reductionStatus = "failed";
    reductionFailure = {
      step: `${reductionOptionsError.step} failed for ${reductionFor}.`,
      detail: reductionOptionsError.detail,
    };
  } else if (reductionVisualizationError) {
    reductionStatus = "failed";
    reductionFailure = {
      step: `Reduction picture type (info) request failed for ${reductionFor}.`,
      detail: reductionVisualizationError,
    };
  } else if (solution === false) {
    // The reduction picture is drawn from the solution, so a failed solve fails it too.
    reductionStatus = "failed";
    reductionFailure = {
      step: `Solve with ${chosenSolver} (needed for the reduction picture) failed for ${reductionFor}.`,
      ...solveError,
    };
  } else if (reductionDataError) {
    reductionStatus = "failed";
    reductionFailure = {
      step: `Reduction picture request failed for ${reductionFor}.`,
      ...reductionDataError,
    };
  } else {
    reductionStatus = pictureStatus(problemReductionData, currentReductionData);
  }

  // Switch Handlers. "Highlight solution" is the last step, so the switch moves the step and
  // showSolution follows from it.
  function handleSwitch1Change(e) {
    setShowGadgets(false);
    setCurrentStep(e.target.checked ? totalSteps - 1 : 0);
  }

  function handleSwitch2Change(e) {
    setShowGadgets(e.target.checked);
    setCurrentStep(0);
  }

  function handleSwitch3Change(e) {
    setShowReduction(e.target.checked);
    if (!e.target.checked) setShowGadgets(false);
  }
  function handleRefreshButton() {
    setSvgIsLoading(false);
    setShowGadgets(false);
    setShowReduction(false);
    setCurrentStep(0);
  }

  function handleRadioChange(type) {
    if (type === "start") setCurrentStep(0);
    else if (type === "back") setCurrentStep((p) => Math.max(0, p - 1));
    else if (type === "forward") setCurrentStep((p) => Math.min(totalSteps - 1, p + 1));
    else if (type === "end") setCurrentStep(totalSteps - 1);
  }

  const logicProps = {
    solverOn: showSolution,
    reductionOn: showReduction,
    gadgetsOn: showGadgets,
  };

  const tip = chosenVisualization
    ? {
        header: visualizationInfo.visualizationName ?? "",
        info:
          visualizationInfo.visualizationDefinition ||
          visualizationInfo.info ||
          visualizationInfo.description ||
          "",
        input: visualizationInfo.inputDescription ?? "",
        output: visualizationInfo.outputDescription ?? "",
        classification: [
          {
            label: "Visualization type",
            value:
              visualizationCategoryLabels(
                tagList(visualizationInfo, "visualizationTypes", "visualizationType"),
              ).join(", ") || "Unclassified",
          },
        ],
        source: visualizationInfo.source,
        credit:
          Array.isArray(visualizationInfo.contributors) && visualizationInfo.contributors.length
            ? visualizationInfo.contributors.join(", ")
            : "",
        componentLink: visualizationInfo.visualizationLink || "",
        sourceLink: visualizationInfo.sourceLink || "",
        sourceFile: visualizationInfo.sourceFile || "",
      }
    : TOOLTIP;

  return (
    <ProblemSection defaultCollapsed={false}>
      <ProblemSection.Header title={CARD.cardHeaderText}>
        <SearchBarExtensible
          placeholder={ACCORDION_FORM_ONE.placeHolder}
          selected={chosenVisualization}
          onSelect={setChosenVisualization}
          options={VisualizationOptions || []}
          optionsMap={VisualizationNameMap}
          optionsDisabled={unrenderableOptions}
          disabledOptionHint="no renderer available"
          // One tag per category the visualization's types fall in (#409); the
          // renderer itself is still picked from visualizationTypeMap's single type.
          optionTag={(key) =>
            visualizationCategoryLabels(
              visualizationTagMap?.get(key) ?? [visualizationTypeMap?.get(key)],
            ).map((label) => ({ label, kind: "visualizationType" }))
          }
          disabled={!problemName || noRenderableOptions}
          disabledMessage={
            noRenderableOptions
              ? "No renderable visualization for this problem"
              : "No visualization available. Please select a problem."
          }
          extenderButtons={(input) => [
            {
              label: `Add new visualization "${input}"`,
              href: `${url}ProblemTemplate/visualization?problemName=${problemName}&visualizationName=${input}`,
            },
          ]}
        />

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
        {/* Controls */}
        <div
          data-tour-id="viz-controls"
          style={{
            border: mode === "dark" ? "2px solid rgba(255,255,255,0.10)" : "2px solid #ccc",
            borderRadius: "8px",
            padding: "16px",
            marginBottom: "20px",
            display: "flex",
            justifyContent: "space-between",
            backgroundColor: surface.surfaceAlt,
            color: text.body,
            flexWrap: "wrap",
          }}
        >
          {/* Refresh + Step navigation */}
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Button
              style={{ backgroundColor: "#43a047" }}
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={handleRefreshButton}
            >
              Refresh
            </Button>

            <Tooltip
              placement="bottom"
              title={isDisabled ? "Navigation disabled during reduction or gadget mode." : ""}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <IconButton disabled={isDisabled} onClick={() => handleRadioChange("start")}>
                  <FastRewind />
                </IconButton>
                <IconButton disabled={isDisabled} onClick={() => handleRadioChange("back")}>
                  <SkipPrevious />
                </IconButton>

                <TextField
                  type="number"
                  variant="filled"
                  value={currentStep}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!isNaN(n) && n >= 0 && n < totalSteps) setCurrentStep(n);
                  }}
                  style={{ width: "70px" }}
                  disabled={isDisabled}
                />

                <IconButton disabled={isDisabled} onClick={() => handleRadioChange("forward")}>
                  <SkipNext />
                </IconButton>
                <IconButton disabled={isDisabled} onClick={() => handleRadioChange("end")}>
                  <FastForward />
                </IconButton>
              </div>
            </Tooltip>
          </div>

          {/* Switches */}
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <FormControlLabel
              sx={{ color: text.body }}
              disabled={disableReduction}
              checked={showReduction}
              control={<Switch />}
              label={SWITCHES.switch3}
              onChange={handleSwitch3Change}
            />
            <FormControlLabel
              sx={{ color: text.body }}
              disabled={!showReduction}
              checked={showGadgets}
              control={<Switch id="highlightGadgets" />}
              label={SWITCHES.switch2}
              onChange={handleSwitch2Change}
            />
            <FormControlLabel
              sx={{ color: text.body }}
              disabled={disableSolution}
              checked={showSolution}
              control={<Switch id="showSolution" />}
              label={SWITCHES.switch1}
              onChange={handleSwitch1Change}
            />
          </div>
        </div>

        {/* Main visualization. Held (a shared link was just opened): nothing is drawn until the
            user asks, since drawing solves and visualizes on the server. */}
        {held ? (
          <div
            data-testid="share-held-pictures"
            style={{
              border: mode === "dark" ? "2px solid rgba(255,255,255,0.10)" : "2px solid #ccc",
              borderRadius: "8px",
              padding: "24px",
              textAlign: "center",
              backgroundColor: surface.surfaceAlt,
              color: text.body,
            }}
          >
            <p style={{ color: text.heading }}>
              This view came from a shared link. Nothing has been drawn yet.
            </p>
            <Button variant="contained" color="secondary" onClick={releaseHold}>
              Show pictures
            </Button>
          </div>
        ) : (
          <VisualizationLogic
            loading={svgIsLoading}
            problemInstance={problemInstance}
            problemVisualizationData={problemVisualizationData}
            reducedVisualizationData={reducedVisualizationData}
            problemSolutionData={defaultSat3SolutionArr}
            visualizationState={logicProps}
            url={url}
            problemName={problemName}
            problemNameMap={problemNameMap}
            chosenReduceTo={chosenReduceTo}
            chosenReductionType={chosenReductionType}
            reductionNameMap={reductionNameMap}
            reducedInstance={reducedInstance}
            chosenSolver={chosenSolver}
            visualizationType={visualizationInfo.visualizationType}
            visualizationName={chosenVisualization}
            problemData={currentProblemData}
            problemStatus={problemStatus}
            problemFailure={problemFailure}
            reductionData={currentReductionData}
            reductionStatus={reductionStatus}
            reductionFailure={reductionFailure}
            showSolutionToggle={showSolution}
            reductionVisualization={reductionVisualization}
          />
        )}
      </ProblemSection.Body>
    </ProblemSection>
  );
}
