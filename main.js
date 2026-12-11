var before = getEl("before")
var liner = getEl("liner")
var command = getEl("typer")
var textarea = getEl("texter")
var terminal = getEl("terminal")
var mainContent = getEl("main-content")
var body = getEl("body")

registerCommands()

// One listener for every command link on the page. It lives on #terminal,
// which `clear` empties but never replaces, so it survives a clear. Links with
// a real href carry no data-cmd and fall straight through to the browser.
terminal.addEventListener("click", function (event) {
    var hit = event.target.closest("[data-cmd]")
    if (!hit) {
        return
    }
    event.preventDefault()
    var name = hit.getAttribute("data-cmd")
    addLine("X:\\Users\\Guest> " + name, "no-animation", 0)
    commander(name)
})

var SUPABASE_URL = "https://zkodgtygleehzklkjsvc.supabase.co"
var SUPABASE_ANON_KEY = "sb_publishable_zjID95Jk3779QiYrj_fPWw_ltxakTQk"
var COMMENT_COOLDOWN_MS = 20000
var LAST_COMMENT_AT_KEY = "last-comment-at-v1"
var GA_MEASUREMENT_ID = window.GA_MEASUREMENT_ID || ""
var analyticsInitialized = false

var git = 0
var commands = []

document.addEventListener("DOMContentLoaded", function() {
    initAnalytics()

    var loadingBar = getEl("loading-bar")
    var loadingText = getEl("loading-text")
    var loadingContainer = getEl("loading-container")
    var width = 0

    function load() {
        if (width >= 100) {

            clearInterval(interval)
            loadingText.textContent = "Complete"
            setTimeout(function() {
                document.body.classList.remove('loading')
                loadingContainer.style.display = 'none'
                getEl("webTitle").style.display = 'none'
                mainContent.style.display = 'block'
                setTimeout(function() {
                    writeLines(getResponsiveBanner(), "banner-line", 20)
                    textarea.focus()
                }, 100)
            }, 500)
        } else {
            width += 33.34
            loadingBar.style.width = width + '%'
        }
    }
    var interval = setInterval(load, 500)
})

window.addEventListener("keyup", enterKey)

textarea.value = ""
command.innerHTML = textarea.value

function enterKey(e) {
    if (document.activeElement !== textarea) {
        return
    }

    if (e.keyCode == 181) {
        document.location.reload(true)
    }
    else {
        if (e.keyCode == 13) {
            commands.push(command.innerHTML)
            git = commands.length
            addLine("X:\\Users\\Guest> " + command.innerHTML, "no-animation", 0)
            commander(command.innerHTML)
            command.innerHTML = ""
            textarea.value = ""
        }
        if (e.keyCode == 38 && git != 0) {
            git -= 1
            textarea.value = commands[git]
            command.innerHTML = textarea.value
        }
        if (e.keyCode == 40 && git != commands.length) {
            git += 1
            if (commands[git] === undefined) {
                textarea.value = ""
            } 
            else {
                textarea.value = commands[git]
            }
        command.innerHTML = textarea.value
        }
    }
}

function commander(cmd) {
    var trimmedCmd = cmd.trim()
    var normalizedCmd = trimmedCmd.toLowerCase()

    // Stays ahead of the registry: the match is on the lowercased string but
    // the argument keeps its original case.
    if (normalizedCmd.startsWith("comment ")) {
        trackEvent("conversation_comment_attempted", {
            channel: "terminal"
        })
        saveComment(trimmedCmd.slice(8))
        return
    }

    var entry = resolveCommand(normalizedCmd)
    if (entry) {
        entry.run()
        return
    }

    addLine("<br>")
    addLine("<span class=\"inherit\">Command not found. For a list of commands, type <span class=\"command\">'help'</span>.</span>", "error", 100)
    addLine("<br>")
}

function newTab(link) {
    setTimeout(function() {
        trackEvent("outbound_link_click", {
            destination: link
        })
        window.open(link, "_blank")
    }, 500)
}

function spacesToNbsp(text) {
    var t = ""
    for (let i = 0; i < text.length; i++) {
        if (text.charAt(i) == " " && text.charAt(i + 1) == " ") {
            t += "&nbsp;&nbsp;"
            i++
        }
        else {
            t += text.charAt(i)
        }
    }
    return t
}

function addLine(text, style, time) {
    var t = spacesToNbsp(text)
    setTimeout(function() {
        var next = document.createElement("p");
        next.innerHTML = t
        next.className = style

        before.parentNode.insertBefore(next, before)

        window.scrollTo(0, document.body.offsetHeight)
    }, time)
}

function writeLines(name, style, time) {
    var lines = []
    name.forEach(function(item) {
        lines.push.apply(lines, wrapToWidth(item, style))
    })
    lines.forEach(function(item, index) {
        addLine(item, style, index * time)
    })
}

function wrapToWidth(text, style) {
    if (/\bbanner-line\b/.test(style || "") || !terminalIsReady()) {
        return [text]
    }

    var probe = document.createElement("p")
    probe.className = style || ""
    probe.innerHTML = spacesToNbsp(text)
    probe.style.visibility = "hidden"
    probe.style.animation = "none"
    probe.style.whiteSpace = "nowrap"
    probe.style.overflow = "hidden"
    before.parentNode.insertBefore(probe, before)

    try {
        if (probe.clientWidth === 0 || probe.scrollWidth <= probe.clientWidth || probe.querySelector("img, video")) {
            return [text]
        }
        return splitAtWraps(probe) || [text]
    } finally {
        probe.remove()
    }
}

function splitAtWraps(probe) {
    var range = document.createRange()

    var indentChars = probe.textContent.match(/^[  ]*(?:[-*][  ]*)?/)[0].length
    var indentPx = 0
    var first = document.createTreeWalker(probe, NodeFilter.SHOW_TEXT).nextNode()
    if (indentChars && first && first.length >= indentChars) {
        range.setStart(first, 0)
        range.setEnd(first, indentChars)
        indentPx = range.getBoundingClientRect().width
    }
    if (indentPx > probe.clientWidth / 2) {
        indentChars = 0
        indentPx = 0
    }

    probe.style.whiteSpace = "pre-wrap"
    probe.style.overflowWrap = "anywhere"
    probe.style.paddingLeft = indentPx + "px"
    probe.style.textIndent = -indentPx + "px"


    var breaks = []
    var lineTop = null
    var walker = document.createTreeWalker(probe, NodeFilter.SHOW_TEXT)
    var node
    while ((node = walker.nextNode())) {
        for (var i = 0; i < node.length; i++) {
            var code = node.data.charCodeAt(i)
            if (/\s/.test(node.data.charAt(i)) || (code >= 0xDC00 && code <= 0xDFFF)) {
                continue
            }
            range.setStart(node, i)
            range.setEnd(node, i + 1)
            var rect = range.getBoundingClientRect()
            if (lineTop === null) {
                lineTop = rect.top
            } else if (rect.top > lineTop + rect.height / 2) {
                breaks.push({ node: node, offset: i })
                lineTop = rect.top
            }
        }
    }

    if (!breaks.length) {
        return null
    }

    var pad = "&nbsp;".repeat(indentChars)
    var pieces = []
    var start = { node: probe, offset: 0 }
    breaks.concat([{ node: probe, offset: probe.childNodes.length }]).forEach(function(end, index) {
        range.setStart(start.node, start.offset)
        range.setEnd(end.node, end.offset)
        pieces.push((index === 0 ? "" : pad) + rangeToHtml(range, probe))
        start = end
    })
    return pieces
}


function rangeToHtml(range, root) {
    var content = range.cloneContents()
    for (var el = range.commonAncestorContainer; el && el !== root; el = el.parentNode) {
        if (el.nodeType === 1) {
            var shell = el.cloneNode(false)
            shell.appendChild(content)
            content = shell
        }
    }
    var holder = document.createElement("div")
    holder.appendChild(content)
    return holder.innerHTML
}

function getEl(elid) {
    return document.getElementById(elid)
}

function newLineBR(txt) {
    return txt.replace(/\n/g, '')
}

function typeToTyper(from, e) {
    e = e || window.event
    var w = getEl("typer")
    var tw = from.value
    w.innerHTML = newLineBR(tw)
}

function shiftCursor(count, e) {
    e = e || window.event
    var keycode = e.keyCode || e.which
    if (keycode == 37 && parseInt(cursor.style.left) >= (0 - ((count - 1) * 10))) {
        cursor.style.left = parseInt(cursor.style.left) - 10 + "px"
    } 
    else if (keycode == 39 && (parseInt(cursor.style.left) + 10) <= 0) {
    cursor.style.left = parseInt(cursor.style.left) + 10 + "px"
    }
}

async function saveComment(rawInput) {
    var parts = rawInput.split("-");
    if (parts.length < 2) {
        trackEvent("conversation_comment_failed", {
            reason: "invalid_format"
        })
        addLine("<br>")
        addLine("Usage: comment name - short message", "error", 0)
        addLine("<br>")
        return
    }

    var name = parts[0].trim();
    var comment = parts.slice(1).join("-").trim()

    if (!name || !comment) {
        trackEvent("conversation_comment_failed", {
            reason: "empty_fields"
        })
        addLine("<br>")
        addLine("Name and comment cannot be empty.", "error", 0)
        addLine("<br>")
        return
    }

    if (name.length > 40 || comment.length > 240) {
        trackEvent("conversation_comment_failed", {
            reason: "max_length_exceeded"
        })
        addLine("<br>")
        addLine("Max length: name 40 characters, comment 240 characters.", "error", 0)
        addLine("<br>")
        return
    }

    var blockedField = getBlockedLanguageField(name, comment)
    if (blockedField) {
        trackEvent("conversation_comment_failed", {
            reason: "profanity_blocked",
            field: blockedField
        })
        addLine("<br>")
        addLine("Comment blocked: keep the " + blockedField + " free of profanity and slurs.", "error", 0)
        addLine("<br>")
        return
    }

    if (!isSupabaseConfigured()) {
        trackEvent("conversation_comment_failed", {
            reason: "supabase_unconfigured"
        })
        addLine("<br>")
        addLine("Supabase is not configured in main.js yet.", "error", 0)
        addLine("<br>")
        return
    }

    var waitMs = getRemainingCooldownMs()
    if (waitMs > 0) {
        trackEvent("conversation_comment_failed", {
            reason: "cooldown_active"
        })
        addLine("<br>")
        addLine("Please wait " + Math.ceil(waitMs / 1000) + "s before posting again.", "error", 0)
        addLine("<br>")
        return
    }

    try {
        var response = await fetch(SUPABASE_URL + "/rest/v1/comments", {
            method: "POST",
            headers: getSupabaseHeaders({
                "Content-Type": "application/json",
                Prefer: "return=minimal"
            }),
            body: JSON.stringify({
                name: name,
                message: comment
            })
        })

        if (!response.ok) {
            var serverMessage = await readUserFacingError(response)
            trackEvent("conversation_comment_failed", {
                reason: "rejected_by_server",
                status: response.status
            })
            addLine("<br>")
            addLine(serverMessage || "Could not save comment right now. Please try again.", "error", 0)
            addLine("<br>")
            return
        }

        setLastCommentAt(Date.now())
        addLine("<br>")
        addLine("Comment saved. Type 'comments' to view.", "color2", 0)
        addLine("<br>")
        trackEvent("conversation_comment_submitted", {
            channel: "terminal",
            name_length: name.length,
            message_length: comment.length
        })
    } catch (error) {
        trackEvent("conversation_comment_failed", {
            reason: "request_failed"
        })
        addLine("<br>")
        addLine("Could not save comment right now. Please try again.", "error", 0)
        addLine("<br>")
    }
}

// The database moderation rules in supabase/comments-hardening.sql tag their
// errors with hint "show-user", so those messages can be shown as written.
async function readUserFacingError(response) {
    try {
        var body = await response.json()
        return body && body.hint === "show-user" ? body.message : ""
    } catch (error) {
        return ""
    }
}

function getBlockedLanguageField(name, comment) {
    if (typeof Profanity === "undefined") {
        return ""
    }

    if (Profanity.check(name).blocked) {
        return "name"
    }

    if (Profanity.check(comment).blocked) {
        return "message"
    }

    return ""
}

function maskBlockedLanguage(text) {
    return typeof Profanity === "undefined" ? text : Profanity.mask(text)
}

function getRemainingCooldownMs() {
    var raw = localStorage.getItem(LAST_COMMENT_AT_KEY)
    var last = Number(raw)
    if (!last || Number.isNaN(last)) {
        return 0
    }

    var elapsed = Date.now() - last
    if (elapsed >= COMMENT_COOLDOWN_MS) {
        return 0
    }

    return COMMENT_COOLDOWN_MS - elapsed
}

function setLastCommentAt(timestampMs) {
    localStorage.setItem(LAST_COMMENT_AT_KEY, String(timestampMs))
}

function isSupabaseConfigured() {
    return SUPABASE_URL.indexOf("YOUR_PROJECT_ID") === -1 && SUPABASE_ANON_KEY.indexOf("YOUR_SUPABASE_ANON_KEY") === -1
}

function getSupabaseHeaders(extraHeaders) {
    return Object.assign({
        apikey: SUPABASE_ANON_KEY,
        Authorization: "Bearer " + SUPABASE_ANON_KEY
    }, extraHeaders || {})
}

async function fetchGlobalComments() {
    var response = await fetch(
        SUPABASE_URL + "/rest/v1/comments?select=name,message,created_at&order=created_at.desc&limit=100",
        {
            method: "GET",
            headers: getSupabaseHeaders()
        }
    )

    if (!response.ok) {
        throw new Error("Failed to load comments")
    }

    var data = await response.json()
    return Array.isArray(data) ? data : []
}

async function showComments() {
    addLine("<br>", "", 0)
    addLine("Add comment with: comment name - short message", "color2", 40)
    addLine("<br>", "", 80)

    if (!isSupabaseConfigured()) {
        addLine("Supabase is not configured in main.js yet.", "error", 120)
        return
    }

    try {
        var comments = await fetchGlobalComments();
        trackEvent("conversation_comments_loaded", {
            comment_count: comments.length
        })
        if (!comments.length) {
            addLine("No comments yet.", "color2", 120)
            return
        }

        var step = 0
        addLine('<span class="command">Comments</span>', "color2 margin", step++ * 50)
        addLine("<br>", "color2 margin", step++ * 50)
        comments.forEach(function(item) {
            var head = escapeHtml(maskBlockedLanguage(item.name)) + " [" + formatCommentTime(item.created_at) + "]"
            addLine(head, "color2 margin comment-head", step++ * 50)
            addLine(escapeHtml(maskBlockedLanguage(item.message)), "color2 margin comment-body", step++ * 50)
            addLine("<br>", "color2 margin", step++ * 50)
        });
    } catch (error) {
        addLine("Could not load comments right now. Please try again.", "error", 120)
    }
}

function formatCommentTime(isoTime) {
    var date = new Date(isoTime)
    if (Number.isNaN(date.getTime())) {
        return "Unknown time"
    }
    return date.toLocaleString()
}

function escapeHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;")
}

function getResponsiveBanner() {
    return window.innerWidth <= 900 ? bannerMobile : banner
}

function isGaConfigured() {
    return /^G-[A-Z0-9]+$/.test(GA_MEASUREMENT_ID) && GA_MEASUREMENT_ID !== "G-XXXXXXXXXX"
}

function initAnalytics() {
    if (analyticsInitialized || !isGaConfigured()) {
        return
    }

    window.dataLayer = window.dataLayer || []
    if (!window.gtag) {
        window.gtag = function() {
            window.dataLayer.push(arguments)
        }
    }

    window.gtag("js", new Date())
    window.gtag("config", GA_MEASUREMENT_ID, {
        send_page_view: true
    })

    var script = document.createElement("script")
    script.async = true
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA_MEASUREMENT_ID)
    document.head.appendChild(script)

    analyticsInitialized = true

    var traffic = getTrafficAttribution()
    trackEvent("site_visit", {
        traffic_source: traffic.source,
        traffic_medium: traffic.medium,
        traffic_campaign: traffic.campaign
    })
}

function trackEvent(eventName, params) {
    if (!isGaConfigured() || !window.gtag) {
        return
    }

    window.gtag("event", eventName, params || {})
}

function getTrafficAttribution() {
    var params = new URLSearchParams(window.location.search)
    var utmSource = params.get("utm_source")
    var utmMedium = params.get("utm_medium")
    var utmCampaign = params.get("utm_campaign")

    if (utmSource || utmMedium || utmCampaign) {
        return {
            source: utmSource || "(not set)",
            medium: utmMedium || "(not set)",
            campaign: utmCampaign || "(not set)"
        }
    }

    if (!document.referrer) {
        return {
            source: "direct",
            medium: "(none)",
            campaign: "(not set)"
        }
    }

    var referrerHost = "referral"
    try {
        referrerHost = new URL(document.referrer).hostname.replace(/^www\./, "")
    } catch (error) {}

    return {
        source: referrerHost || "referral",
        medium: "referral",
        campaign: "(not set)"
    }
}


function hasTextSelection() {
    var selection = window.getSelection()
    return !!selection && selection.toString().length > 0
}

function terminalIsReady() {
    return mainContent.style.display !== "none"
}

function refocusTexter() {
    if (!terminalIsReady() || document.activeElement === textarea || hasTextSelection()) {
        return
    }
    textarea.focus({ preventScroll: true })
}

var usesTouchPointer = window.matchMedia && window.matchMedia("(pointer: coarse)").matches

if (!usesTouchPointer) {
    document.addEventListener("mouseup", function (event) {
        if (event.target.closest("input, select, button, textarea, [contenteditable]")) {
            return
        }
        setTimeout(refocusTexter, 0)
    })
}

window.addEventListener("focus", function () {
    setTimeout(refocusTexter, 0)
})

document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
        refocusTexter()
    }
})

window.addEventListener("keydown", function (event) {
    if (!terminalIsReady() || document.activeElement === textarea) {
        return
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
        return
    }
    if (event.target.closest && event.target.closest("input, select, textarea, [contenteditable]")) {
        return
    }

    if (event.key && event.key.length === 1) {
        textarea.focus({ preventScroll: true })
        textarea.value += event.key
        command.innerHTML = newLineBR(textarea.value)
        event.preventDefault()
    } else if (event.key === "Backspace") {
        textarea.focus({ preventScroll: true })
        textarea.value = textarea.value.slice(0, -1)
        command.innerHTML = newLineBR(textarea.value)
        event.preventDefault()
    } else if (event.key === "Enter" || event.key === "ArrowUp" || event.key === "ArrowDown") {
        textarea.focus({ preventScroll: true })
    }
})
