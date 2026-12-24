// =========================================================
// CANVAS
// =========================================================

function prepareCanvas(
    canvas
) {

    const rect =
        canvas.getBoundingClientRect();


    const dpr =
        window.devicePixelRatio ||
        1;


    canvas.width =
        Math.max(
            1,
            Math.floor(
                rect.width *
                dpr
            )
        );


    canvas.height =
        Math.max(
            1,
            Math.floor(
                rect.height *
                dpr
            )
        );


    const ctx =
        canvas.getContext(
            "2d"
        );


    ctx.setTransform(
        dpr,
        0,
        0,
        dpr,
        0,
        0
    );


    ctx.clearRect(
        0,
        0,
        rect.width,
        rect.height
    );


    return {
        ctx,
        width: rect.width,
        height: rect.height
    };

}


// =========================================================
// CONTAR POR CAMPO
// =========================================================

function countBy(
    data,
    field
) {

    const result = {};


    data.forEach(
        item => {

            const key =
                safeText(
                    item[field]
                ).trim() ||
                "Sin dato";


            result[key] =
                (
                    result[key] ||
                    0
                ) + 1;

        }
    );


    return result;
}


// =========================================================
// GRÁFICO DONA
// =========================================================

function drawDonut(
    canvas,
    values,
    title
) {

    const {
        ctx,
        width,
        height
    } =
        prepareCanvas(
            canvas
        );


    const entries =
        Object.entries(
            values
        );


    if (
        entries.length === 0
    ) {

        ctx.fillStyle =
            COLORS.gray;

        ctx.font =
            "12px Segoe UI";

        ctx.textAlign =
            "center";

        ctx.fillText(
            "Sin datos",
            width / 2,
            height / 2
        );

        return;

    }


    const total =
        entries.reduce(
            (sum, [, value]) =>
                sum + value,
            0
        );


    const palette = [
        COLORS.green,
        COLORS.red,
        COLORS.blue,
        COLORS.orange,
        COLORS.purple,
        COLORS.yellow,
        COLORS.gray
    ];


    const centerX =
        width * 0.33;

    const centerY =
        height * 0.50;


    const radius =
        Math.min(
            width,
            height
        ) * 0.27;


    const innerRadius =
        radius * 0.58;


    let start =
        -Math.PI / 2;


    entries.forEach(
        (
            [label, value],
            index
        ) => {

            const angle =
                total > 0
                    ? (
                        value /
                        total
                    ) *
                    Math.PI *
                    2
                    : 0;


            ctx.beginPath();

            ctx.arc(
                centerX,
                centerY,
                radius,
                start,
                start + angle
            );

            ctx.arc(
                centerX,
                centerY,
                innerRadius,
                start + angle,
                start,
                true
            );

            ctx.closePath();


            ctx.fillStyle =
                colorEstado(label, index, palette);


            ctx.fill();


            start +=
                angle;

        }
    );


    ctx.fillStyle =
        COLORS.dark;

    ctx.textAlign =
        "center";

    ctx.font =
        "700 18px Segoe UI";

    ctx.fillText(
        total.toLocaleString(
            "es-EC"
        ),
        centerX,
        centerY
    );


    ctx.font =
        "10px Segoe UI";

    ctx.fillStyle =
        COLORS.gray;

    ctx.fillText(
        title,
        centerX,
        centerY + 18
    );


    const legendX =
        width * 0.62;

    let legendY =
        40;


    ctx.textAlign =
        "left";


    entries.forEach(
        (
            [label, value],
            index
        ) => {

            const percentage =
                total > 0
                    ? (
                        value /
                        total *
                        100
                    )
                    : 0;


            ctx.fillStyle =
                colorEstado(label, index, palette);


            ctx.fillRect(
                legendX,
                legendY - 8,
                9,
                9
            );


            ctx.fillStyle =
                COLORS.dark;

            ctx.font =
                "10px Segoe UI";


            ctx.fillText(
                `${label}: ${value} (${percentage.toFixed(1)}%)`,
                legendX + 15,
                legendY
            );


            legendY +=
                22;

        }
    );

}


// =========================================================
// BARRAS HORIZONTALES
// =========================================================

function drawHorizontalBars(
    canvas,
    entries,
    color
) {

    const {
        ctx,
        width,
        height
    } =
        prepareCanvas(
            canvas
        );


    if (
        entries.length === 0
    ) {

        ctx.fillStyle =
            COLORS.gray;

        ctx.font =
            "12px Segoe UI";

        ctx.textAlign =
            "center";

        ctx.fillText(
            "Sin datos",
            width / 2,
            height / 2
        );

        return;

    }


    const max =
        Math.max(
            ...entries.map(
                item =>
                    item[1]
            ),
            1
        );


    const left =
        Math.min(
            150,
            width * 0.35
        );


    const right =
        45;


    const top =
        15;


    const rowHeight =
        Math.max(
            20,
            (
                height -
                top -
                15
            ) /
            entries.length
        );


    entries.forEach(
        (
            [label, value],
            index
        ) => {

            const y =
                top +
                index *
                rowHeight;


            ctx.fillStyle =
                COLORS.dark;

            ctx.font =
                "9px Segoe UI";

            ctx.textAlign =
                "right";


            ctx.fillText(
                label.length > 22
                    ? label.substring(
                        0,
                        22
                    ) + "..."
                    : label,
                left - 8,
                y + 12
            );


            const barWidth =
                (
                    width -
                    left -
                    right
                ) *
                (
                    value /
                    max
                );


            ctx.fillStyle =
                color;


            ctx.fillRect(
                left,
                y + 2,
                barWidth,
                Math.max(
                    10,
                    rowHeight - 8
                )
            );


            ctx.fillStyle =
                COLORS.dark;

            ctx.textAlign =
                "left";


            ctx.fillText(
                Number.isInteger(
                    value
                )
                    ? value
                    : value.toFixed(1),
                left +
                barWidth +
                6,
                y + 12
            );

        }
    );

}


// =========================================================
// PROMEDIO POR CAMPO
// =========================================================

function averageBy(
    data,
    groupField,
    valueField
) {

    const groups = {};


    data.forEach(
        item => {

            const group =
                safeText(
                    item[groupField]
                ).trim() ||
                "Sin dato";


            const value =
                validNumber(
                    item[valueField]
                );


            // No considerar registros sin días
            if (
                value === null || value < 0
            ) {

                return;

            }


            if (
                !groups[group]
            ) {

                groups[group] = {
                    sum: 0,
                    count: 0
                };

            }


            groups[group].sum +=
                value;


            groups[group].count +=
                1;

        }
    );


    return Object.entries(
        groups
    ).map(
        (
            [key, value]
        ) => [

            key,

            value.count > 0
                ? (
                    value.sum /
                    value.count
                )
                : 0

        ]
    );

}


// =========================================================
// GRÁFICOS
// =========================================================

function renderCharts(
    data
) {

    // -----------------------------------------------------
    // ESTADO FINAL
    // -----------------------------------------------------

    drawDonut(
        pie,
        countBy(
            data,
            "estadoFinal"
        ),
        "Avisos"
    );


    // -----------------------------------------------------
    // ESTADO TIEMPO
    // -----------------------------------------------------

    drawDonut(
        pieTiempo,
        countBy(
            data,
            "estadoTiempo"
        ),
        "Avisos"
    );


    // -----------------------------------------------------
    // RESPONSABLE
    // -----------------------------------------------------

    drawResponsablesEstado(resp, data);

    // -----------------------------------------------------
    // PROMEDIO POR RESPONSABLE
    // CORREGIDO: dias
    // -----------------------------------------------------

    const promedioResponsable =
        averageBy(
            data,
            "responsable",
            "dias"
        )
        .sort(
            (a, b) =>
                b[1] -
                a[1]
        )
        .slice(
            0,
            12
        );


    drawHorizontalBars(
        avgResp,
        promedioResponsable,
        COLORS.orange
    );


    // -----------------------------------------------------
    // AVISOS POR MES
    // -----------------------------------------------------

    drawMonthlyStatusTrend(month, data);


    // -----------------------------------------------------
    // PROMEDIO POR MES
    // CORREGIDO: dias
    // -----------------------------------------------------

    const promedioMes =
        averageBy(
            data,
            "mes",
            "dias"
        );


    drawMonthlyAverageColumns(avgMonth, promedioMes);

}




// =========================================================
// AVISOS POR MES Y ESTADO FINAL: COLUMNAS APILADAS + TENDENCIA
// Los totales provienen exclusivamente de API filtrada.
// =========================================================
function drawMonthlyStatusTrend(canvas, data) {
    const {ctx,width:w,height:h}=prepareCanvas(canvas);
    const names=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
    const alias={ene:0,feb:1,mar:2,abr:3,may:4,jun:5,jul:6,ago:7,sep:8,set:8,oct:9,nov:10,dic:11};
    const norm=v=>String(v??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
    const groups=new Map();
    for(const item of data){
        const date=String(item.fechaAviso??'').trim();
        const dm=date.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/);
        const iso=date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        let mi=dm?Number(dm[2])-1:iso?Number(iso[2])-1:-1;
        const year=dm?Number(dm[3]):iso?Number(iso[1]):null;
        if(mi<0||mi>11){const token=norm(item.mes).split(/[\s\/-]+/)[0];mi=names.indexOf(token);if(mi<0)mi=alias[token.slice(0,3)]??-1;}
        if(mi<0||mi>11)continue;
        const key=`${year??'sin-anio'}-${mi}`;
        if(!groups.has(key))groups.set(key,{year,mi,abierto:0,cerrado:0,revisar:0,total:0});
        const g=groups.get(key), status=norm(item.estadoFinal);
        if(status.includes('cerrad'))g.cerrado++;
        else if(status.includes('revis'))g.revisar++;
        else g.abierto++;
        g.total++;
    }
    const all=[...groups.values()];
    if(!all.length){ctx.fillStyle='#64748b';ctx.font='13px Segoe UI';ctx.textAlign='center';ctx.fillText('No hay avisos para los filtros seleccionados',w/2,h/2);return;}
    // Mantener enero y los meses intermedios incluso si no tienen avisos.
    // Cuando hay varios años sin filtrar, mostrar el año más reciente para no mezclar años.
    const years=all.filter(g=>g.year!=null).map(g=>g.year);
    const selectedYear=years.length?Math.max(...years):null;
    const current=all.filter(g=>g.year===selectedYear);
    const lastMonth=Math.max(...current.map(g=>g.mi));
    const months=Array.from({length:lastMonth+1},(_,mi)=>current.find(g=>g.mi===mi)||{year:selectedYear,mi,abierto:0,cerrado:0,revisar:0,total:0});
    const color={abierto:'#1680ea',cerrado:'#20a464',revisar:'#f97316'};
    const compact=w<540,left=compact?33:43,right=12,top=43,bottom=39;
    const pw=Math.max(50,w-left-right),ph=Math.max(70,h-top-bottom);
    const maxTotal=Math.max(1,...months.map(m=>m.total));
    const ymax=Math.max(5,Math.ceil(maxTotal*1.15/5)*5);
    const yy=v=>top+ph-v/ymax*ph,xx=i=>left+pw*(i+.5)/months.length;
    const legend=[['Abiertos',color.abierto],['Cerrados',color.cerrado],['Revisar',color.revisar]];
    ctx.font=compact?'9px Segoe UI':'11px Segoe UI';ctx.textAlign='left';
    const step=compact?Math.min(86,pw/3):96;
    legend.forEach(([label,c],i)=>{const x=left+i*step;ctx.fillStyle=c;ctx.fillRect(x,10,9,9);ctx.fillStyle='#34516e';ctx.fillText(label,x+13,19);});
    for(let i=0;i<=4;i++){
        const v=ymax*i/4,y=yy(v);
        ctx.strokeStyle='#e5edf6';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(left+pw,y);ctx.stroke();
        ctx.fillStyle='#667e99';ctx.font='10px Segoe UI';ctx.textAlign='right';ctx.fillText(String(Math.round(v)),left-7,y+3);
    }
    const bw=Math.max(5,Math.min(54,pw/months.length*.57));
    months.forEach((m,i)=>{
        const x=xx(i)-bw/2;let base=0;
        for(const [field,c] of [['abierto',color.abierto],['cerrado',color.cerrado],['revisar',color.revisar]]){
            const val=m[field];if(!val)continue;
            const y=yy(base+val),bh=yy(base)-y;ctx.fillStyle=c;ctx.fillRect(x,y,bw,bh);
            if(bh>=17&&bw>=24){ctx.fillStyle='#fff';ctx.font='bold 10px Segoe UI';ctx.textAlign='center';ctx.fillText(String(val),xx(i),y+bh/2+3);}
            base+=val;
        }
        if(m.total){ctx.fillStyle='#102d53';ctx.font='bold 11px Segoe UI';ctx.textAlign='center';ctx.fillText(String(m.total),xx(i),Math.max(top+7,yy(m.total)-7));}
        ctx.fillStyle='#536c88';ctx.font=compact?'9px Segoe UI':'10px Segoe UI';ctx.textAlign='center';ctx.fillText(compact?names[m.mi].slice(0,3):names[m.mi].slice(0,3),xx(i),h-15);
    });
}

// Gráfico mensual de columnas: utiliza el promedio REAL de dias calculado por averageBy.
function drawMonthlyAverageColumns(canvas, entries) {
    const {ctx,width,height}=prepareCanvas(canvas);
    if (!entries.length) {
        ctx.fillStyle="#64748b";ctx.textAlign="center";ctx.font="13px Segoe UI";
        ctx.fillText("Sin notificaciones con días registrados",width/2,height/2);return;
    }
    const months={ene:0,enero:0,feb:1,febrero:1,mar:2,marzo:2,abr:3,abril:3,may:4,mayo:4,jun:5,junio:5,jul:6,julio:6,ago:7,agosto:7,sep:8,septiembre:8,setiembre:8,oct:9,octubre:9,nov:10,noviembre:10,dic:11,diciembre:11};
    const monthIndex=label=>{const t=String(label).toLowerCase().trim();const k=t.replace(/[áéíóú]/g,x=>({á:'a',é:'e',í:'i',ó:'o',ú:'u'}[x])).split(/[ \/-]/)[0];return months[k]??months[k.slice(0,3)]??99;};
    const sorted=[...entries].sort((a,b)=>monthIndex(a[0])-monthIndex(b[0]));
    const L=38,R=15,T=26,B=46, plotW=Math.max(20,width-L-R),plotH=Math.max(20,height-T-B);
    const max=Math.max(3,...sorted.map(x=>Number(x[1])||0))*1.2;
    ctx.textAlign="right";ctx.font="11px Segoe UI";
    for(let i=0;i<=4;i++){let val=max*i/4,y=T+plotH*(1-i/4);ctx.strokeStyle="#e5edf6";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(width-R,y);ctx.stroke();ctx.fillStyle="#64748b";ctx.fillText(val.toFixed(1),L-7,y+4);}
    const y3=T+plotH*(1-3/max);ctx.save();ctx.setLineDash([5,4]);ctx.strokeStyle="#ef4444";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(L,y3);ctx.lineTo(width-R,y3);ctx.stroke();ctx.restore();
    ctx.textAlign="right";ctx.fillStyle="#dc2626";ctx.font="10px Segoe UI";ctx.fillText("Meta 3 días",width-R,y3-5);
    const step=plotW/sorted.length,bw=Math.min(42,step*.65);
    sorted.forEach(([label,raw],i)=>{const value=Number(raw)||0;const bh=plotH*value/max;const x=L+step*i+(step-bw)/2,y=T+plotH-bh;
      ctx.fillStyle=value>3?"#f59e0b":(i===sorted.length-1?"#0755ad":"#2389f7");ctx.fillRect(x,y,bw,bh);
      ctx.fillStyle="#163b65";ctx.textAlign="center";ctx.font="bold 11px Segoe UI";ctx.fillText(value.toLocaleString('es-EC',{minimumFractionDigits:1,maximumFractionDigits:1}),x+bw/2,Math.max(13,y-6));
      ctx.fillStyle="#526982";ctx.font="10px Segoe UI";ctx.fillText(String(label).slice(0,9),x+bw/2,height-19);
    });
}

function colorEstado(label, i, palette) {
    const key = String(label).toUpperCase();
    if (key.includes("CERRAD") || key === "DENTRO DE TIEMPO") return COLORS.green;
    if (key === "VENCIDO") return COLORS.wine;
    if (key === "PENDIENTE DE EJECUCIÓN") return COLORS.blue;
    if (key.includes("ABIER") || key === "FUERA DE TIEMPO") return COLORS.red;
    if (key === "POR NOTIFICAR" || key.includes("REVIS")) return COLORS.orange;
    return palette[i % palette.length];
}
function drawResponsablesEstado(canvas, data) {
    const grupos = new Map();
    for (const a of data) {
        if (a.estadoFinal === "Revisar") continue;
        const k = a.responsable;
        if (!grupos.has(k)) grupos.set(k, [0,0]);
        grupos.get(k)[a.estadoFinal === "Aviso cerrado" ? 1 : 0]++;
    }
    const rows = [...grupos.entries()].sort((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1]);
    if (!rows.length) return drawHorizontalBars(canvas, [], COLORS.blue);
    const {ctx,width,height}=prepareCanvas(canvas);
    const left=Math.min(115,width*.34), right=30, top=32;
    const max=Math.max(...rows.map(([,v])=>v[0]+v[1]),1);
    const step=Math.max(1,(height-top-8)/rows.length), area=Math.max(1,width-left-right);
    ctx.font="10px Segoe UI"; ctx.textAlign="left";
    ctx.fillStyle=COLORS.red; ctx.fillText("■ Abiertos",left,12);
    ctx.fillStyle=COLORS.green; ctx.fillText("■ Cerrados",left+75,12);
    rows.forEach(([label,[a,c]],i)=>{
        const y=top+i*step, wa=area*a/max, wc=area*c/max;
        ctx.font="10px Segoe UI"; ctx.fillStyle=COLORS.dark; ctx.textAlign="right";
        ctx.fillText(label.slice(0,19),left-5,y+Math.min(11,step));
        ctx.fillStyle=COLORS.red; ctx.fillRect(left,y,wa,Math.max(1,step-4));
        ctx.fillStyle=COLORS.green; ctx.fillRect(left+wa,y,wc,Math.max(1,step-4));
        ctx.fillStyle=COLORS.dark; ctx.textAlign="left"; ctx.fillText(String(a+c),left+wa+wc+4,y+Math.min(11,step));
    });
}
