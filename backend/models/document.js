const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema({
    originalName :{type :String,required :true},
    filePath :{type:String,required:true},
    mimeType: {type: String},
    status :{type:String,default :"uploaded"},
    createdAt :{type:Date,default:Date.now},
})

module.exports = mongoose.model("Document",documentSchema);
