// Mongoose schema & model for uploaded documents (single source of truth for the `documents` collection).
const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema({
    originalName :{type :String,required :true},
    filePath :{type:String,required:true},
    mimeType: {type: String},
    status :{type:String,default :"uploaded"},
    createdAt :{type:Date,default:Date.now}, 
    // Date.now (no parens) runs per new document, not once at load time.
})


//Compiles the schema into a `Document` model (maps to the `documents` collection in MongoDB).
module.exports = mongoose.model("Document",documentSchema);

// NOTE:
// Mongoose model collection mapping ("Document" -> documents):
// Mongoose lowercases and pluralizes the first argument to mongoose.model() by default.
// Override explicitly with a 3rd arg: mongoose.model("Document", schema, "custom_name") 
// or { collection: "custom_name" } in the schema options.

