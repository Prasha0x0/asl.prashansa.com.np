import { blockStarts, duration } from './src/scene/timeline.mjs';

const domain = 'asl.prashansa.com.np';
const repo = 'https://github.com/Prasha0x0/' + domain;
/** @type {Array<[string, number, number, string, string, string, string]>} */
const storyboard = [
  ['a',0,1.7,'A','The curled thumb','A small network reads handshapes in your browser. Your picture stays on your device.','I matched points between three diffuse-light photographs of one hand. The points keep their photographed colours. Their shallow depth is an illustration.'],
  ['s',2.65,4.6,'S','A small shift','Watch the thumb cross the closed fingers.','The fingers stay curled. Moving the thumb changes the letter.'],
  ['l',5.3,7.6,'L','An open angle','The index finger rises and the thumb opens away from it.','Each point travels to a fixed partner in the next photograph.'],
  ['input',8,10.3,'Input','Into the square','The L settles into the square the network reads.','I resize the crop to 128 × 128 RGB pixels and normalise each colour channel.'],
  ['one',blockStarts[0],11.8,'Block 1','Edges','Bright patches show where a filter responded most.','Each tile shows one filter’s measured response to the same L crop. Brightness is scaled within each tile. The wall brings one of the sixteen maps closer.'],
  ['two',blockStarts[1],13.95,'Block 2','Neighbourhoods','Smaller maps combine nearby details.','Pooling halves the side of the map. The second block has 32 channels.'],
  ['three',blockStarts[2],15.2,'Block 3','Parts of a hand','Bright patches now span more of the hand.','This block has 64 channels, each 32 pixels across before pooling.'],
  ['four',blockStarts[3],16.35,'Block 4','A last look','The last maps use a coarser grid.','Each of the 128 channels has a 16 × 16 response before averaging.'],
  ['means',17,17.7,'Means','One value per map','Each square holds the average response of one channel.','The classifier combines all 128 values to score each of the 36 possible classes. These raw scores, called logits, are turned into probabilities. The moving squares illustrate that change of representation.'],
  ['answer',19.25,20.3,'Answer','The winning letter','L takes nearly all the probability on this crop.','The bars use one linear probability scale. The short marks below the baseline locate the other classes. This hand was in the fine-tuning data.'],
  ['return',21,22.5,'Return','Back to A','The scores loosen into points and the hand closes again.','The last frame leads back to the first.'],
];
const chapters = storyboard.map(([id,start,still,label,title,detail,reading]) => ({id,start,still,label,title,detail,reading}));
export default {
  name: 'ASL letters', slug: 'asl', domain, worker: domain.replaceAll('.', '-'),
  description: 'Follow one handshape through a small image classifier, then test what it reads when the hand changes.',
  author: 'Prashansa Tuladhar', repo, licence: 'MIT',
  links: {portfolio:'https://prashansa.com.np',hub:'https://wia.prashansa.com.np',repo,
    colab:'https://colab.research.google.com/github/Prasha0x0/'+domain+'/blob/main/notebooks/asl_colab.ipynb',
    data:'https://www.kaggle.com/datasets/ayuraj/asl-dataset'},
  palette: {
    light:{paper:'#f4efe6',ink:'#251f1c',muted:'#655b52',line:'#998b7d'},
    dark:{paper:'#131112',ink:'#f3e7d7',muted:'#cbbcad',line:'#796c60'}
  },
  accent:{light:'#544437',dark:'#e0cbb2'}, classes:['#ad9075','#dfc7aa'],
  fonts:{display:'Newsreader, Georgia, serif',body:'Manrope, system-ui, sans-serif'},
  pages:{story:true,lab:true,paper:true,about:true},
  film:{duration,chapters,poster:{wide:1.7,tall:1.7,og:7.6,card:7.6},loop:{start:1,length:7}},
};
export const routes=['/','/lab/','/paper/','/about/'];
