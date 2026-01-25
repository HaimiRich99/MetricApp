let dictionary = {};

// 1. INITIALIZATION & EVENT LISTENERS
document.addEventListener('DOMContentLoaded', async () => {
    // Load Dictionary
    const statusEl = document.getElementById('dictStatus');
    try {
        const response = await fetch('mydict.json');
        if (!response.ok) throw new Error();
        dictionary = await response.json();
        statusEl.textContent = "Dizionario Attivo";
        statusEl.classList.add('status-ok');
    } catch (e) {
        statusEl.textContent = "Modalità Algoritmica";
    }

    // Attach Button Click
    document.getElementById('analyzeBtn').addEventListener('click', analyzePoem);

    // Attach Toggle Changes (Real-time update)
    ['sinalefeCheck', 'boldCheck', 'colorCheck'].forEach(id => {
        document.getElementById(id).addEventListener('change', analyzePoem);
    });
});

// 2. CORE LOGIC FUNCTIONS
function isVowel(c) { return /[aàeèéèiìoòóuùy]/i.test(c); }

function getRhymeColor(char) {
    if (!char) return 'transparent';
    const palette = ['#FFB7B2', '#B5EAD7', '#C7CEEA', '#FFDAC1', '#E2F0CB', '#FF9AA2', '#97C1A9', '#8FCACA', '#FFFFD1', '#D6EAF8', '#E6B0AA', '#D7BDE2'];
    return palette[char.charCodeAt(0) % palette.length];
}

function divideWordFallback(word) {
    word = word.toLowerCase();
    let syll = [], cur = "";
    const indivisible = /^(s[bcdfglmnpqrstvz]|gn|gl|sc|ch|gh|[bcdfgptv][lr])/;
    for (let i = 0; i < word.length; i++) {
        cur += word[i];
        let n = word[i+1], n2 = word[i+2];
        if (!n) { syll.push(cur); cur=""; continue; }
        let isV = isVowel(word[i]), nIsV = isVowel(n), n2IsV = n2 ? isVowel(n2) : false;
        let nextIsCluster = n && n2 && indivisible.test(n + n2);
        let nextIsDouble = (n && n2 && n === n2);
        if (isV && (nextIsCluster && !nextIsDouble)) { syll.push(cur); cur = ""; }
        else if (isV && !nIsV && n2IsV) { syll.push(cur); cur = ""; }
        else if (!isV && n === word[i]) { syll.push(cur); cur = ""; }
        else if (word[i] === 'c' && n === 'q') { syll.push(cur); cur = ""; }
        else if (!isV && !nIsV) { if (!indivisible.test(word[i]+n)) { syll.push(cur); cur = ""; } }
        else if (isV && nIsV) { if (/[aeoàèéòó]/.test(word[i]) && /[aeoàèéòó]/.test(n)) { syll.push(cur); cur = ""; } }
    }
    return syll.filter(s => s.length > 0);
}

function getSyllablesSmart(word) {
    const cleanWord = word.toLowerCase().trim().normalize('NFC').replace(/[^a-zàèéìòóù]/g, '');
    if (!cleanWord) return [];
    if (dictionary[cleanWord] && dictionary[cleanWord].hyphenation) {
        const rawSyllables = dictionary[cleanWord].hyphenation.normalize('NFC').split(/[\u2027\u00B7.-]/).filter(s => s.trim().length > 0);
        const explicitAccentFound = rawSyllables.some(s => /[àèéìòóù]/.test(s));
        let charIndex = 0; 
        return rawSyllables.map((s, index) => {
            let hasAccent = explicitAccentFound ? /[àèéìòóù]/.test(s) : (rawSyllables.length === 1 || index === rawSyllables.length - 2);
            const len = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]/gi, "").length;
            const displayText = cleanWord.substr(charIndex, len);
            charIndex += len;
            return { text: displayText, isStressed: hasAccent };
        });
    }
    return divideWordFallback(cleanWord).map(s => ({ text: s, isStressed: false }));
}

function scanLine(line, applySinalefe) {
    const rawWords = line.trim().split(/\s+/);
    let structuredSyllables = [];
    rawWords.forEach(wordStr => {
        if(!wordStr) return;
        const sylls = getSyllablesSmart(wordStr);
        sylls.forEach((sObj, idx) => {
            structuredSyllables.push({ t: sObj.text, isStressed: sObj.isStressed, isEnd: idx === sylls.length - 1, isStart: idx === 0 });
        });
    });
    if (!applySinalefe) return structuredSyllables;
    let merged = [];
    for (let i=0; i<structuredSyllables.length; i++) {
        let c = structuredSyllables[i], n = structuredSyllables[i+1];
        if (n && c.isEnd && n.isStart && isVowel(c.t.slice(-1)) && isVowel(n.t[0])) {
            merged.push({ t: c.t + "‿" + n.t, isStressed: c.isStressed || n.isStressed });
            i++;
        } else { merged.push(c); }
    }
    return merged;
}

function getEnding(line) {
    const words = line.trim().split(/\s+/);
    const last = words[words.length-1]?.toLowerCase().normalize('NFC').replace(/[^a-zàèéìòóù]/g, '');
    if (!last || last.length < 2) return null;
    for(let i=0; i<last.length; i++) if("àèéìòóù".includes(last[i])) return last.substring(i);
    return last.slice(-3);
}

function calculateScheme(endings) {
    let scheme = [], pool = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", map = {}, c = 0;
    endings.forEach(end => {
        if (!end) { scheme.push(null); return; }
        if (map[end]) { scheme.push(map[end]); }
        else {
            let sym = pool[c % pool.length];
            map[end] = sym;
            scheme.push(sym);
            c++;
        }
    });
    return scheme;
}

// 3. MAIN UI UPDATE FUNCTION
function analyzePoem() {
    const rawText = document.getElementById('poemInput').value;
    const useSin = document.getElementById('sinalefeCheck').checked;
    const showStress = document.getElementById('boldCheck').checked;
    const showColor = document.getElementById('colorCheck').checked;
    
    const stanzas = rawText.trim().split(/\n\s*\n/);
    const lines = rawText.split('\n');
    const tbody = document.getElementById('tableBody');
    tbody.innerHTML = '';

    let validLines = 0, endings = [], rowsData = [], counts = {};

    lines.forEach((line, i) => {
        if (!line.trim()) {
            rowsData.push({ empty: true });
            endings.push(null);
            return;
        }
        let syllObjs = scanLine(line, useSin);
        let count = syllObjs.length;
        let end = getEnding(line);
        counts[count] = (counts[count]||0)+1;
        validLines++;
        endings.push(end);
        rowsData.push({ id: i+1, sylls: syllObjs, count: count, empty: false, endingRaw: end });
    });

    const rhymeSyms = calculateScheme(endings);
    let visualIndex = 1;
    
    rowsData.forEach((row, i) => {
        if (row.empty) {
            const trSpacer = document.createElement('tr');
            trSpacer.className = 'stanza-spacer';
            trSpacer.innerHTML = '<td colspan="4"></td>';
            tbody.appendChild(trSpacer);
            return;
        }

        const tr = document.createElement('tr');
        const rhymeChar = rhymeSyms[i];
        const color = getRhymeColor(rhymeChar);
        const syllables = row.sylls;
        const endingLen = row.endingRaw ? row.endingRaw.length : 0;
        let currentLen = 0;
        let htmlSyllables = [];
        
        // Loop backwards to identify rhyme syllables
        for (let k = syllables.length - 1; k >= 0; k--) {
            let sObj = syllables[k];
            let cleanText = sObj.t.replace(/[^a-zA-Zàèéìòóù]/g, '');
            let isRhymePart = (k === syllables.length - 1) || (currentLen < endingLen);
            let classes = ['syll'];
            if (sObj.isStressed && showStress) classes.push('syll-stressed');
            
            let style = "";
            if (isRhymePart && rhymeChar && showColor) {
                style = `background-color: ${color};`;
                currentLen += cleanText.length;
            }
            htmlSyllables.unshift(`<span class="${classes.join(' ')}" style="${style}">${sObj.t}</span>`);
        }

        tr.innerHTML = `
            <td class="col-num">${visualIndex++}</td>
            <td class="col-text">${htmlSyllables.join('<span class="syllable-break">·</span>')}</td>
            <td class="col-metric">${row.count}</td>
            <td class="col-rhyme">${rhymeChar || ''}</td>
        `;
        tbody.appendChild(tr);
    });

    document.getElementById('stanzaCount').innerText = rawText.trim() ? stanzas.length : 0;
    document.getElementById('lineCount').innerText = validLines;
    let max=0, dom="-";
    for(let [k,v] of Object.entries(counts)) if(v>max){ max=v; dom=k; }
    document.getElementById('domSyllable').innerText = dom;
    document.getElementById('stats-area').style.display = 'flex';
    document.getElementById('results-area').style.display = 'block';
}