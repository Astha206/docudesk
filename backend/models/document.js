// Mongoose schema & model for uploaded documents (single source of truth for the `documents` collection).
const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema({
    originalName :{type :String,required :true},
    filePath :{type:String,required:true},
    mimeType: {type: String},
    status :{type:String,
    enum: ["uploaded", "processing", "extracted", "auto_approved", "needs_review", "approved", "rejected", "failed"],
    default :"uploaded"},
    routingIssues: { type: [mongoose.Schema.Types.Mixed], default: [] },
    extraction :{ 
     fields : mongoose.Schema.Types.Mixed, // Stores the validated invoice JSON as-is without duplicating the Zod schema in Mongoose.
     promptVersion: String,
     model : String,
     tokensIn : Number,
     tokensOut : Number,
     estimatedCost :Number,
     latencyMs : Number,
     attempts :Number,
     rawReply : String, // The unparsed/raw text response from the model
    },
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

