import fresh from '../../../results/notebook-run.json';
export {fresh};
import history from '../../../results/notebook-history.json';
import held from '../../../results/held-hands.json';
import original from '../../../results/random-split.json';
import own from '../../../results/own-crops.json';
import detectors from '../../../results/detectors.json';
import publicSet from '../../../results/public-data.json';
import film from '../scene/assets/film.json';
export {history, held, original, own, detectors, publicSet, film};
export const percent = (fraction:number, digits=1) => (fraction*100).toFixed(digits)+'%';
export const checkpoints = [
  {name:'MyArch',result:own.MyArch},
  {name:'MyArch, fine-tuned',result:own.MyArch_finetuned},
  {name:'MyArch v2',result:own.MyArch_v2},
  {name:'ResNet18 v2',result:own.ResNet18_v2}
];
