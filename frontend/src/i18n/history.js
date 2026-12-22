// =============================================================================
// history.js — text of the session summary shown after "Finish session"
// (components/SessionSummary.jsx) and of the patient's session history on
// their home page (components/SessionHistory.jsx), in all 8 app languages.
// Merged into the app strings by ui.js; `err` holds the server's messages
// (matched in errors.js). Every language must have every key (directory.test.js).
// =============================================================================

export const HISTORY = {
  en: {
    sumTarget: (deg) => `Target ${deg}°`,
    sumTime: 'Time',
    sumPraise: {
      good: 'Great work! Most of your reps reached the target.',
      mixed: 'Good effort. Try to move a little further on each rep, if it feels safe.',
      low: 'Keep going. Only move as far as feels safe; your range will improve with practice.',
    },
    sumChartTitle: 'Every rep',
    sumChartLabel: (good, total, target) => `${good} of ${total} reps reached the ${target}° target`,
    sumRep: (n, deg) => `Rep ${n}: ${deg}°`,
    sumReached: 'Reached the target',
    sumShort: 'Short of the target',
    err: {
    },
  },

  fr: {
    sumTarget: (deg) => `Objectif ${deg}°`,
    sumTime: 'Durée',
    sumPraise: {
      good: 'Excellent travail ! La plupart de vos répétitions ont atteint l’objectif.',
      mixed: 'Bel effort. Essayez d’aller un peu plus loin à chaque répétition, si c’est sans danger.',
      low: 'Continuez. N’allez pas plus loin que ce qui est sûr ; votre amplitude s’améliorera avec la pratique.',
    },
    sumChartTitle: 'Chaque répétition',
    sumChartLabel: (good, total, target) => `${good} répétitions sur ${total} ont atteint l’objectif de ${target}°`,
    sumRep: (n, deg) => `Répétition ${n} : ${deg}°`,
    sumReached: 'Objectif atteint',
    sumShort: 'Objectif non atteint',
    err: {
    },
  },

  ar: {
    sumTarget: (deg) => `الهدف ${deg}°`,
    sumTime: 'المدة',
    sumPraise: {
      good: 'عمل رائع! معظم تكراراتك وصلت إلى الهدف.',
      mixed: 'مجهود جيد. حاول أن تتحرك أبعد قليلاً في كل تكرار، إذا كان ذلك آمناً.',
      low: 'استمر. تحرك فقط إلى الحد الذي تشعر أنه آمن؛ سيتحسن مدى حركتك مع التمرين.',
    },
    sumChartTitle: 'كل تكرار',
    sumChartLabel: (good, total, target) => `${good} من ${total} تكرارات وصلت إلى هدف ${target}°`,
    sumRep: (n, deg) => `التكرار ${n}: ${deg}°`,
    sumReached: 'وصل إلى الهدف',
    sumShort: 'لم يصل إلى الهدف',
    err: {
    },
  },

  hyw: {
    sumTarget: (deg) => `Նպատակ ${deg}°`,
    sumTime: 'Տեւողութիւն',
    sumPraise: {
      good: 'Հիանալի աշխատանք։ Ձեր կրկնութիւններուն մեծ մասը հասաւ նպատակին։',
      mixed: 'Լաւ ջանք։ Ամէն կրկնութեան քիչ մը աւելի հեռու շարժեցէք, եթէ ապահով է։',
      low: 'Շարունակեցէք։ Շարժեցէք միայն այնքան, որքան ապահով կը զգաք․ ձեր շարժման սահմանը պիտի բարելաւուի։',
    },
    sumChartTitle: 'Իւրաքանչիւր կրկնութիւն',
    sumChartLabel: (good, total, target) => `${total} կրկնութիւններէն ${good}-ը հասաւ ${target}° նպատակին`,
    sumRep: (n, deg) => `Կրկնութիւն ${n}՝ ${deg}°`,
    sumReached: 'Հասաւ նպատակին',
    sumShort: 'Չհասաւ նպատակին',
    err: {
    },
  },

  es: {
    sumTarget: (deg) => `Objetivo ${deg}°`,
    sumTime: 'Tiempo',
    sumPraise: {
      good: '¡Buen trabajo! La mayoría de tus repeticiones alcanzaron el objetivo.',
      mixed: 'Buen esfuerzo. Intenta llegar un poco más lejos en cada repetición, si te resulta seguro.',
      low: 'Sigue así. Muévete solo hasta donde te sientas seguro; tu movilidad mejorará con la práctica.',
    },
    sumChartTitle: 'Cada repetición',
    sumChartLabel: (good, total, target) => `${good} de ${total} repeticiones alcanzaron el objetivo de ${target}°`,
    sumRep: (n, deg) => `Repetición ${n}: ${deg}°`,
    sumReached: 'Alcanzó el objetivo',
    sumShort: 'No alcanzó el objetivo',
    err: {
    },
  },

  de: {
    sumTarget: (deg) => `Ziel ${deg}°`,
    sumTime: 'Dauer',
    sumPraise: {
      good: 'Super gemacht! Die meisten Wiederholungen haben das Ziel erreicht.',
      mixed: 'Gute Leistung. Versuche, bei jeder Wiederholung etwas weiter zu kommen, wenn es sich sicher anfühlt.',
      low: 'Bleib dran. Beweg dich nur so weit, wie es sich sicher anfühlt; deine Beweglichkeit wird mit Übung besser.',
    },
    sumChartTitle: 'Jede Wiederholung',
    sumChartLabel: (good, total, target) => `${good} von ${total} Wiederholungen haben das Ziel von ${target}° erreicht`,
    sumRep: (n, deg) => `Wiederholung ${n}: ${deg}°`,
    sumReached: 'Ziel erreicht',
    sumShort: 'Ziel nicht erreicht',
    err: {
    },
  },

  it: {
    sumTarget: (deg) => `Obiettivo ${deg}°`,
    sumTime: 'Durata',
    sumPraise: {
      good: 'Ottimo lavoro! La maggior parte delle ripetizioni ha raggiunto l’obiettivo.',
      mixed: 'Buon impegno. Prova ad andare un po’ più lontano a ogni ripetizione, se ti senti sicuro.',
      low: 'Continua così. Muoviti solo fin dove ti senti sicuro; la tua mobilità migliorerà con la pratica.',
    },
    sumChartTitle: 'Ogni ripetizione',
    sumChartLabel: (good, total, target) => `${good} ripetizioni su ${total} hanno raggiunto l’obiettivo di ${target}°`,
    sumRep: (n, deg) => `Ripetizione ${n}: ${deg}°`,
    sumReached: 'Obiettivo raggiunto',
    sumShort: 'Obiettivo non raggiunto',
    err: {
    },
  },

  tr: {
    sumTarget: (deg) => `Hedef ${deg}°`,
    sumTime: 'Süre',
    sumPraise: {
      good: 'Harika iş! Tekrarlarınızın çoğu hedefe ulaştı.',
      mixed: 'İyi çaba. Güvenli hissediyorsanız her tekrarda biraz daha ileri gitmeyi deneyin.',
      low: 'Devam edin. Yalnızca güvenli hissettiğiniz kadar hareket edin; hareket açıklığınız pratikle gelişecek.',
    },
    sumChartTitle: 'Her tekrar',
    sumChartLabel: (good, total, target) => `${total} tekrarın ${good} tanesi ${target}° hedefine ulaştı`,
    sumRep: (n, deg) => `Tekrar ${n}: ${deg}°`,
    sumReached: 'Hedefe ulaştı',
    sumShort: 'Hedefe ulaşmadı',
    err: {
    },
  },
}
