import {studies,hit,duration} from './forms.js'

const arts=['sword_ittoryu','sword_xiaoyaowuxiang','staff_yuejiaqiang']
export function schoolIndex(event){
 const school=arts.indexOf(event?.martialArtId)
 if(school<0)return -1
 const name=event.move?.replace(/^绝[技招]·/,'')
 if(!name && Number.isInteger(event.moveIndex) && event.moveIndex>=0 && event.moveIndex<8)
   return school*8+event.moveIndex
 return studies.findIndex(([title],i)=>(i>>3)===school && title===name)
}

// Keep contact on the logged event and allow 830 ms of follow-through.
// Reserve the first 130 ms after contact for the held accent and recoil.
export function schoolTime(local,contact){
 const age=local-contact
 if(age<=0)return hit*Math.max(0,local)/Math.max(1,contact)
 if(age<130)return hit+age*1.25
 return Math.min(duration,hit+162.5+(age-130)*(duration-hit-162.5)/700)
}
function replayTime(t,turn,contact){
 if(!t)return contact
 if(t<=hit)return turn+(contact-turn)*t/hit
 const age=t-hit
 return contact+(age<=162.5?age/1.25:130+(age-162.5)*700/(duration-hit-162.5))
}

const score=[
 [[1210,'saber',.52,.95],[0,'chop',.74,1]],
 [[1180,'saber',.49,.88],[0,'cut',.74,.88]],
 [[1210,'slash',.55,.9],[0,'chop',.66,1.18]],
 [[1300,'swing',.46,1.1],[0,'pierce',.82,1]],
 [[1225,'sweep',.52,.78],[0,'cut',.78,.84]],
 [[1305,'sleeve',.46,1.32],[0,'cut',.64,1.28]],
 [[968,'sweep',.36,1.15],[1240,'slash',.53,1.14],[0,'chop',.67,1.07]],
 [[1160,'draw',.49,1.1],[0,'cut',.81,1.18],[2810,'guard',.25,1.3]],
 [[604,'wave',.22,.85],[1210,'sweep',.4,.87],[0,'cut',.64,.87],[0,'kick',.48,.88],[1775,'sleeve',.19,.8]],
 [[382,'sleeve',.29,1.3],[838,'sleeve',.25,1.15],[1242,'slash',.44,1.1],[0,'cut',.72,1.12]],
 [[977,'draw',.24,1.1],[1280,'sweep',.44,1.12],[0,'chop',.69,1.12],[0,'heavy',.44,1.15]],
 [[605,'sleeve',.3,1.12],[966,'sleeve',.29,1.2],[1235,'slash',.46,1.21],[0,'cut',.76,1.1]],
 [[1211,'slash',.43,.93],[0,'pierce',.82,1.07],[0,'kick',.35,.83]],
 [[862,'sleeve',.19,.83],[1360,'swing',.3,1.42],[0,'pierce',.71,1.28],[0,'jab',.38,1.26]],
 [[692,'sweep',.25,1.12],[1140,'sleeve',.31,.91],[0,'cut',.69,1.05],[0,'kick',.39,1.02]],
 [[653,'wave',.24,.88],[1010,'sleeve',.31,.85],[1188,'slash',.55,.79],[0,'cut',.72,.84],[0,'heavy',.54,1],[1640,'land',.3,.93]],
 [[402,'staff',.24,1.27],[1288,'staff',.47,1.14],[0,'pierce',.77,1]],
 [[1075,'sweep',.4,.76],[0,'pole',.72,.88],[1690,'staff',.32,.94]],
 [[825,'staff',.27,.76],[1190,'sweep',.56,.69],[0,'heavy',.67,.81],[0,'pole',.55,.81]],
 [[479,'land',.31,.85],[1230,'staff',.46,.85],[0,'pole',.68,.77],[0,'heavy',.41,.91]],
 [[389,'staff',.27,1.14],[710,'sweep',.3,1.17],[958,'staff',.29,.97],[1250,'sweep',.38,1.05],[0,'pole',.72,1.08]],
 [[1205,'sweep',.56,.87],[0,'pole',.7,1.05],[0,'kick',.43,.96],[1845,'land',.39,.88]],
 [[770,'staff',.38,1.25],[1000,'staff',.31,1.32],[1208,'staff',.39,1.4],[1350,'swing',.31,1.32],[0,'pierce',.76,.91]],
 [[557,'sleeve',.29,.88],[1018,'land',.32,.97],[1298,'staff',.56,.99],[0,'pierce',.72,.92],[0,'pole',.48,.83]]
]
const onset={cut:.019,chop:.008,pierce:.017,kick:.006,pole:.017,jab:.009,heavy:.01}

export function schoolSounds(index,turn,outcome){
 const missed=outcome.type==='dodge'
 const sounds=score[index].filter(([at])=>at || (!missed&&outcome.amount>0))
 if(missed)sounds.push([1360,'dodge',.31,1.25])
 return sounds.map(([at,id,volume,rate])=>({
   time:replayTime(at,turn,outcome.time),id,volume,rate,
   trim:at?0:onset[id]||0,accent:!at,arsenal:true
 }))
}
