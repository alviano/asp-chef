<script>
    import {track} from "$lib/track";
    import { onDestroy, onMount, tick, untrack } from "svelte";
    import {scaleLinear, scaleOrdinal} from "d3-scale";
    import {zoom, zoomIdentity} from "d3-zoom";
    import {schemeCategory10} from "d3-scale-chromatic";
    import {pointer, select, selectAll} from "d3-selection";
    import {drag} from "d3-drag";
    import {forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY} from "d3-force";
    import {Card} from "$lib/ui";
    import {Utils} from "$lib/utils";
    import {consts} from "$lib/consts";

    const d3 = {
        zoom,
        zoomIdentity,
        scaleLinear,
        scaleOrdinal,
        schemeCategory10,
        select,
        selectAll,
        pointer,
        drag,
        forceSimulation,
        forceLink,
        forceManyBody,
        forceCenter,
        forceCollide,
        forceX,
        forceY,
    };


    /**
     * @typedef {Object} Props
     * @property {any} graph
     * @property {any} predicate
     * @property {any} copy_layout
     * @property {any} max_height
     * @property {string} [search_pattern]
     * @property {string} [search_color]
     * @property {string} [search_text_color]
     */

    /** @type {Props} */
    let {
        graph,
        predicate,
        copy_layout,
        max_height,
        search_pattern = "",
        search_color = "yellow",
        search_text_color = "red"
    } = $props();

    const defaults = $derived({
        node_radius: 20,
        node_color: "lightgray",
        node_text_color: "black",
        node_font: "8px monospace",
        node_opacity:  1,
        node_shape: "circle",
        node_undraggable: false,
        link_color:  "darkgrey",
        link_text_color:  "white",
        link_opacity:  1,
        undirected: false,
        ...graph.defaults
    });

    let canvas = $state();

    let transform = d3.zoomIdentity;
    let context = null;
    let simulation;

    const arrowLength = 20;
    const arrowAngle = Math.PI / 15;
    const zoom_graph = d3.zoom()
        .scaleExtent([1 / 10, 8])
        .on("zoom", zoomed);


    async function copy_layout_to_clipboard() {
        if (copy_layout) {
            await navigator.clipboard.writeText(
                graph.nodes.map(
                    node => `${predicate}(node(${node.id}), fx(${Math.round(node.x)}), fy(${Math.round(node.y)})).`
                ).join('\n')
            );
        }
    }

    function build_regex(search_pattern) {
        try {
            return new RegExp(search_pattern, 'ig');
        } catch {
            return null;
        }
    }

    async function init() {
        fullSizeCanvas();

        graph.nodes.forEach(node => {
            node.search_result = null;
        });

        await update_search(search);
    }

    async function update_search(search) {
        if (context === null) {
            return;
        }
        graph.nodes.forEach(node => {
            node.search_result = null;
            if (search !== null) {
                const search_result = Utils.keep_occurrences(node.label, search);
                if (search_result.replaceAll(consts.SYMBOLS.SEARCH_FAIL, '').length > 0) {
                    node.search_result = search_result;
                }
            }
        });
        graph.links.forEach(link => {
            link.search_result = null;
            if (search !== null) {
                const search_result = Utils.keep_occurrences(link.label, search);
                if (search_result.replaceAll(consts.SYMBOLS.SEARCH_FAIL, '').length > 0) {
                    link.search_result = search_result.replaceAll('\n', consts.SYMBOLS.NEW_LINE);
                }
            }
        });
        simulationUpdate();
    }

    // a link from a node to itself is an arc above it, with its label on the top
    function draw_loop(link, width4px) {
        const { x, y } = link.source;
        const radius = link.source.radius || defaults.node_radius;
        const top = y - radius * 2.1;
        const angle = Math.PI / 6;      // of the ends of the arc, from the vertical
        const [dx, dy] = [radius * Math.sin(angle), radius * Math.cos(angle)];

        context.globalAlpha = link.opacity ?? defaults.link_opacity;
        context.lineWidth = 6;
        context.fillStyle = context.strokeStyle = link.search_result !== null && search_color !== '' ? search_color : (link.color || defaults.link_color);
        context.beginPath();
        context.moveTo(x - dx, y - dy);
        context.bezierCurveTo(x - radius * 1.4, top, x + radius * 1.4, top, x + dx, y - dy);
        context.stroke();
        if (!(link.undirected ?? defaults.undirected)) {
            context.beginPath();
            context.moveTo(x + dx, y - dy);
            context.lineTo(x + dx - 1, y - dy - arrowLength * 0.8);
            context.lineTo(x + dx + arrowLength * 0.7, y - dy - arrowLength * 0.6);
            context.fill();
        }
        context.globalAlpha = 1;

        context.font = "4px monospace";
        context.fillStyle = link.text_color || defaults.link_text_color;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(Utils.abbreviate(link.label, Math.floor(radius * 1.4 / width4px)), x, y - radius * 1.8);
    }

    function draw_link(link, width4px) {
        if (link.source === link.target) {
            draw_loop(link, width4px);
            return;
        }
        const dx = link.target.x - link.source.x;
        const dy = link.target.y - link.source.y;
        const source_radius = link.source.radius || defaults.node_radius;
        const target_radius = link.target.radius || defaults.node_radius;
        const angle = Math.atan2(dy, dx);
        const length = Math.sqrt(dx * dx + dy * dy) - source_radius - target_radius;

        context.globalAlpha = link.opacity ?? defaults.link_opacity;
        context.lineWidth = 6;
        context.fillStyle = context.strokeStyle = link.search_result !== null && search_color !== '' ? search_color : (link.color || defaults.link_color);
        context.beginPath();
        context.moveTo(link.source.x + source_radius * Math.cos(angle), link.source.y + source_radius * Math.sin(angle));
        if (link.undirected || (link.undirected === undefined && defaults.undirected)) {
            context.lineTo(link.target.x - (target_radius - 1) * Math.cos(angle), link.target.y - (target_radius - 1) * Math.sin(angle));
            context.stroke();
        } else {
            context.lineTo(link.target.x - (target_radius + arrowLength - 1) * Math.cos(angle), link.target.y - (target_radius + arrowLength - 1) * Math.sin(angle));
            context.stroke();
            context.moveTo(link.target.x - target_radius * Math.cos(angle), link.target.y - target_radius * Math.sin(angle));
            context.lineTo(link.target.x - (target_radius + arrowLength) * Math.cos(angle - arrowAngle), link.target.y - (target_radius + arrowLength) * Math.sin(angle - arrowAngle));
            context.lineTo(link.target.x - (target_radius + arrowLength) * Math.cos(angle + arrowAngle), link.target.y - (target_radius + arrowLength) * Math.sin(angle + arrowAngle));
            context.fill();
        }
        context.globalAlpha = 1;

        context.font = "4px monospace";
        context.fillStyle = link.text_color || defaults.link_text_color;
        context.textAlign = "start";
        context.textBaseline = "middle";
        context.translate(link.source.x + source_radius * Math.cos(angle), link.source.y + source_radius * Math.sin(angle))
        context.rotate(angle);
        if (link.search_result) {
            context.lineWidth = 1.5;
            context.strokeStyle = search_text_color;
            context.strokeText(Utils.abbreviate(link.search_result.replaceAll(consts.SYMBOLS.SEARCH_FAIL, ' '), Math.floor(length / width4px) - 2), width4px, 0);
        }
        context.fillText(Utils.abbreviate(link.label, Math.floor(length / width4px) - 2), width4px, 0);
        context.rotate(-angle);
        context.translate(-link.source.x - source_radius * Math.cos(angle), -link.source.y - source_radius * Math.sin(angle))
    }

    function draw_node(node) {
        context.globalAlpha = node.opacity ?? defaults.node_opacity;
        context.beginPath();
        const radius = node.radius || defaults.node_radius;
        const shape = node.shape || defaults.node_shape;
        if (shape === 'circle') {
            context.arc(node.x, node.y, radius, 0, 2 * Math.PI);
        } else if (shape === 'square') {
            context.moveTo(node.x - radius, node.y - radius);
            context.lineTo(node.x + radius, node.y - radius);
            context.lineTo(node.x + radius, node.y + radius);
            context.lineTo(node.x - radius, node.y + radius);
            context.closePath();
        } else if (Array.isArray(shape)) {
            const coords = shape;
            context.moveTo(node.x + coords[0], node.y + coords[1]);
            for (let i = 2; i < coords.length; i += 2) {
                context.lineTo(node.x + coords[i], node.y + coords[i+1]);
            }
            context.closePath();
        }
        if (node.search_result !== null && search_color !== '') {
            context.fillStyle = search_color;
        } else {
            context.fillStyle = node.color || defaults.node_color;
        }
        context.fill();
        context.globalAlpha = 1;

        context.font = node.font || defaults.node_font;
        context.fillStyle = node.text_color || defaults.node_text_color;
        context.textAlign = "center";
        context.textBaseline = "middle";
        if (node.search_result !== null) {
            context.lineWidth = 1.5;
            context.strokeStyle = search_text_color;
            context.strokeText(node.search_result.replaceAll(consts.SYMBOLS.SEARCH_FAIL, ' '), node.x, node.y);
        }
        context.fillText(node.label, node.x, node.y);

        const image = node.image || defaults.node_image;
        if (image) {
            const img = new Image();
            img.src = image;
            context.drawImage(img, node.x - radius, node.y - radius, radius * 2, radius * 2);
        }
    }

    function simulationUpdate() {
        if (context === null) {
            return;
        }

        context.save();
        context.clearRect(0, 0, context.canvas.width, context.canvas.height);
        context.translate(transform.x, transform.y);
        context.scale(transform.k, transform.k);
        graph.links.forEach((link) => {
            context.font = "4px monospace";
            const metrics = context.measureText("M");
            draw_link(link, metrics.width || 2.4);
        });
        graph.nodes.forEach((node) => {
            draw_node(node);
        });
        context.restore();
    }

    function zoomed(currentEvent) {
        transform = currentEvent.transform;
        simulationUpdate();
    }

    // Use the d3-force simulation to locate the node
    function draggable_node(x, y) {
        const node = simulation?.find(transform.invertX(x), transform.invertY(y), defaults.node_radius);
        return node && !(node.undraggable ?? defaults.node_undraggable) ? node : null;
    }

    // on the nodes that can be dragged (`grab` is missing in some pointer themes: they would show the normal arrow)
    function show_cursor(event) {
        if (event.buttons === 0) {
            canvas.style.cursor = draggable_node(event.offsetX, event.offsetY) ? 'move' : '';
        }
    }

    function drag_subject(currentEvent) {
        const node = draggable_node(currentEvent.x, currentEvent.y);
        if (node) {
            node.x = transform.applyX(node.x);
            node.y = transform.applyY(node.y);
        }
        return node;
    }

    function drag_started(currentEvent) {
        if (!currentEvent.active) {
            simulation.alphaTarget(0.3).restart();
        }
        if (currentEvent.subject.fx !== undefined && currentEvent.subject._fx === undefined) {
            currentEvent.subject._fx = currentEvent.subject.fx;
        }
        if (currentEvent.subject.fy !== undefined && currentEvent.subject._fy === undefined) {
            currentEvent.subject._fy = currentEvent.subject.fy;
        }
        currentEvent.subject.fx = transform.invertX(currentEvent.subject.x);
        currentEvent.subject.fy = transform.invertY(currentEvent.subject.y);
    }

    function dragged(currentEvent) {
        currentEvent.subject.fx = transform.invertX(currentEvent.x);
        currentEvent.subject.fy = transform.invertY(currentEvent.y);
    }

    function drag_ended(currentEvent) {
        copy_layout_to_clipboard();

        if (!currentEvent.active) {
            simulation.alphaTarget(0);
        }
        if (currentEvent.subject._fx !== undefined) {
            currentEvent.subject.fx = currentEvent.subject._fx;
        } else {
            currentEvent.subject.fx = undefined;
        }
        if (currentEvent.subject._fy !== undefined) {
            currentEvent.subject.fy = currentEvent.subject._fy;
        } else {
            currentEvent.subject.fy = undefined;
        }
    }

    function fullSizeCanvas() {
        // Make it visually fill the positioned parent
        canvas.style.width = "100%";
        canvas.style.height = "100%";
        // ...then set the internal size to match
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetHeight;
    }

    const resizeObserver = new ResizeObserver(() => {
        init();
    });

    onMount(async () => {
        resizeObserver.observe(canvas);
        context = canvas.getContext("2d");

        await tick();
        await init();

        simulation = d3
            .forceSimulation(graph.nodes)
            .force("link", d3.forceLink(graph.links).id((link) => link.id).distance((link) => link.target.y - link.source.y))
            .force("charge", d3.forceManyBody().strength(5))
            .force("center", d3.forceCenter(canvas.width / 2, canvas.height / 2))
            .force('collide', d3.forceCollide().radius((node) => (node.radius || defaults.node_radius) * 2))
            .on("tick", simulationUpdate);

        d3.select(canvas)
            .call(
                d3
                    .drag()
                    .container(canvas)
                    .subject(drag_subject)
                    .on("start", drag_started)
                    .on("drag", dragged)
                    .on("end", drag_ended)
            )
            .call(zoom_graph)
            .call(zoom_graph.transform, transform);
    });

    onDestroy(() => {
        resizeObserver.disconnect();
    });
    let search = $derived(build_regex(search_pattern));
    $effect.pre(() => {
        track(search_color, search);  // dependencies of the legacy `$:` statement
        untrack(() => {
            update_search(search);
        });
    });
</script>

<Card class="paper" data-theme="chef" style="height: {max_height}px;">
    <canvas bind:this={canvas} onpointermove={show_cursor}></canvas>
</Card>
