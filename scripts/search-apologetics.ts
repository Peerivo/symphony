import {discoverApologetics} from "../lib/apologetic-discovery";
const query=process.argv.slice(2).join(" ");
console.log(JSON.stringify({query,results:discoverApologetics(query)},null,2));
